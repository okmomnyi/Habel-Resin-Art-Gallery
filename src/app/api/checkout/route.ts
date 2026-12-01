import { createHash, randomBytes } from "node:crypto";
import { DiscountType, OrderStatus, PaymentStatus, Prisma, ProductType, UserRole } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { getCurrentActor } from "@/modules/identity/service";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { reserveStockInTransaction, type StockLine } from "@/modules/inventory/service";
import { applyPercentDiscount, calculateVat, formatKes, parseKes } from "@/modules/orders/money";
import { allocateAmount, calculateCheckoutTotals, decimalPercentageToBasisPoints, requirePayableTotal, UnpayableTotalError } from "@/modules/checkout/pricing";
import { getConfiguredShippingOptions } from "@/modules/shipping/options";
import { allowsTestPickup, testPickupCode } from "@/modules/shipping/test-pickup";
import { getPendingOrderExpiry, MAX_CHECKOUT_QUANTITY, reservationDeadline } from "@/modules/orders/reservation";
import { releaseDueReservations } from "@/modules/orders/expiration";
import { checkoutTransaction, isCheckoutConflict } from "@/modules/checkout/transaction";

const checkoutSchema = z.object({
  idempotencyKey: z.string().uuid(),
  lines: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(MAX_CHECKOUT_QUANTITY) })).min(1).max(40),
  addressId: z.string().uuid(),
  shippingOptionCode: z.string().min(1).max(40),
  couponCode: z.string().trim().max(40).optional(),
}).strict();

class CheckoutError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) { super(message); }
}

function jsonCheckoutError(error: unknown): Response {
  if (error instanceof UnpayableTotalError) return Response.json({ error: { code: error.code, message: error.message } }, { status: 400 });
  if (error instanceof CheckoutError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  if (error instanceof Error && error.message.startsWith("INSUFFICIENT_STOCK:")) return Response.json({ error: { code: "INSUFFICIENT_STOCK", message: "Another customer reserved this stock. Review the available quantities in your cart." } }, { status: 409 });
  if (isCheckoutConflict(error)) return Response.json({ error: { code: "CHECKOUT_CONFLICT", message: "Stock or order details changed during checkout. Please try again." } }, { status: 409 });
  return jsonError(error);
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`checkout:${requestClientKey(request)}`, { limit: 8, windowMs: 60 * 60 * 1000 });
    const actor = await getCurrentActor();
    if (!actor || actor.role !== UserRole.CUSTOMER) throw new CheckoutError("AUTHENTICATION_REQUIRED", "Sign in to complete checkout.", 401);
    const input = checkoutSchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { id: actor.userId }, select: { email: true, emailVerifiedAt: true, phone: true } });
    if (!user?.emailVerifiedAt) throw new CheckoutError("EMAIL_VERIFICATION_REQUIRED", "Verify your email before checkout.", 403);
    const shippingOptions = await getConfiguredShippingOptions();
    const shipping = shippingOptions.find((option) => option.code === input.shippingOptionCode);
    if (!shipping) throw new CheckoutError("SHIPPING_OPTION_UNAVAILABLE", "Choose a currently configured delivery option.", 409);
    const canonicalPayload = JSON.stringify({
      addressId: input.addressId,
      couponCode: input.couponCode?.toUpperCase() ?? null,
      lines: [...input.lines].sort((a, b) => a.productId.localeCompare(b.productId)),
      shippingOptionCode: input.shippingOptionCode,
    });
    const payloadHash = createHash("sha256").update(canonicalPayload).digest("hex");

    await releaseDueReservations({ items: { some: { productId: { in: input.lines.map(line => line.productId) } } } });
    const created = await checkoutTransaction(async (tx) => {
      const previous = await tx.order.findUnique({ where: { checkoutIdempotencyKey: input.idempotencyKey } });
      if (previous) {
        if (previous.userId !== actor.userId || previous.checkoutPayloadHash !== payloadHash) throw new CheckoutError("IDEMPOTENCY_KEY_REUSED", "This checkout request key was already used for a different request.", 409);
        const deadline = reservationDeadline(previous);
        if (previous.status !== "PENDING_PAYMENT" || deadline <= new Date()) throw new CheckoutError("CHECKOUT_CLOSED", "This checkout has ended. Review your cart and start a new checkout.", 409);
        return { id: previous.id, orderNumber: previous.orderNumber, expiresAt: deadline.toISOString(), currency: previous.currency, subtotal: previous.subtotal.toFixed(2), discount: previous.discountAmount.toFixed(2), shipping: previous.shippingAmount.toFixed(2), tax: previous.taxAmount.toFixed(2), total: previous.totalAmount.toFixed(2) };
      }
      const address = await tx.address.findFirst({ where: { id: input.addressId, userId: actor.userId } });
      if (!address) throw new CheckoutError("ADDRESS_NOT_FOUND", "Select one of your saved delivery addresses.", 400);
      const grouped = new Map<string, number>();
      for (const line of input.lines) grouped.set(line.productId, (grouped.get(line.productId) ?? 0) + line.quantity);
      if ([...grouped.values()].some((quantity) => quantity > MAX_CHECKOUT_QUANTITY)) throw new CheckoutError("QUANTITY_LIMIT", `A product quantity cannot exceed ${MAX_CHECKOUT_QUANTITY}.`, 400);
      const products = await tx.product.findMany({
        where: { id: { in: [...grouped.keys()] }, isPublished: true, deletedAt: null },
        include: { inventory: { where: { variantId: null }, take: 1 } },
      });
      if (products.length !== grouped.size) throw new CheckoutError("PRODUCT_UNAVAILABLE", "One or more products are no longer available.", 409);
      if (shipping.code === testPickupCode && !allowsTestPickup(products)) throw new CheckoutError("SHIPPING_OPTION_UNAVAILABLE", "Test pickup is only available for checkout test items.", 409);
      const byId = new Map(products.map((product) => [product.id, product]));
      const lines = [...grouped].map(([productId, quantity]) => {
        const product = byId.get(productId)!;
        if (product.productType === ProductType.READY_MADE && product.stockTrackingEnabled) {
          const stock = product.inventory[0];
          const available = stock ? stock.quantityOnHand - stock.quantityReserved : 0;
          if (quantity > available) throw new CheckoutError("INSUFFICIENT_STOCK", `Only ${available} available for ${product.name}. Update your cart before checking out.`, 409);
        }
        return { product, quantity, baseAmount: parseKes(product.price.toFixed(2)) * BigInt(quantity) };
      });
      const subtotal = lines.reduce((sum, line) => sum + line.baseAmount, 0n);
      const shippingAmount = parseKes(shipping.amount);

      let coupon: Prisma.CouponGetPayload<{ include: { products: true; categories: true } }> | null = null;
      let couponProductIds = new Set<string>();
      let couponCategoryIds = new Set<string>();
      if (input.couponCode) {
        coupon = await tx.coupon.findUnique({ where: { code: input.couponCode.toUpperCase() }, include: { products: true, categories: true } });
        if (!coupon || !coupon.isActive || coupon.startAt > new Date() || (coupon.expiresAt && coupon.expiresAt <= new Date())) throw new CheckoutError("COUPON_INVALID", "That coupon is unavailable or has expired.", 400);
        if (coupon.minimumOrderValue && subtotal < parseKes(coupon.minimumOrderValue.toFixed(2))) throw new CheckoutError("COUPON_MINIMUM_NOT_MET", "The cart does not meet this coupon’s minimum order value.", 400);
        if (coupon.usageLimit !== null) {
          const uses = await tx.couponRedemption.count({ where: { couponId: coupon.id } });
          if (uses >= coupon.usageLimit) throw new CheckoutError("COUPON_LIMIT_REACHED", "This coupon has reached its usage limit.", 409);
        }
        if (coupon.perCustomerLimit !== null) {
          const uses = await tx.couponRedemption.count({ where: { couponId: coupon.id, userId: actor.userId } });
          if (uses >= coupon.perCustomerLimit) throw new CheckoutError("COUPON_CUSTOMER_LIMIT_REACHED", "You have already used this coupon the maximum number of times.", 409);
        }
        couponProductIds = new Set(coupon.products.map((target) => target.productId));
        couponCategoryIds = new Set(coupon.categories.map((target) => target.categoryId));
      }
      const eligible = lines.map(({ product, baseAmount }) => {
        if (!coupon) return 0n;
        const hasTarget = couponProductIds.size > 0 || couponCategoryIds.size > 0;
        return !hasTarget || couponProductIds.has(product.id) || (product.categoryId !== null && couponCategoryIds.has(product.categoryId)) ? baseAmount : 0n;
      });
      if (coupon && !eligible.some((amount) => amount > 0n)) throw new CheckoutError("COUPON_NO_MATCH", "That coupon does not apply to these products.", 400);
      let discount = 0n;
      if (coupon) {
        const eligibleSubtotal = eligible.reduce((sum, amount) => sum + amount, 0n);
        const maximum = coupon.maximumDiscount ? parseKes(coupon.maximumDiscount.toFixed(2)) : undefined;
        if (coupon.discountType === DiscountType.PERCENTAGE) {
          const percentageBasisPoints = decimalPercentageToBasisPoints(coupon.discountValue);
          if (percentageBasisPoints > 10000) throw new CheckoutError("COUPON_INVALID", "This coupon has an invalid discount value.", 409);
          discount = applyPercentDiscount(eligibleSubtotal, percentageBasisPoints, maximum);
        } else {
          discount = parseKes(coupon.discountValue.toFixed(2));
        }
        if (maximum !== undefined && discount > maximum) discount = maximum;
        if (discount > eligibleSubtotal) discount = eligibleSubtotal;
      }
      const discountShares = allocateAmount(discount, eligible);
      const tax = await tx.taxConfiguration.findFirst({
        where: { effectiveFrom: { lte: new Date() }, OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] },
        orderBy: { effectiveFrom: "desc" },
      });
      const totals = calculateCheckoutTotals({
        subtotal,
        discount,
        shipping: shippingAmount,
        vatRegistered: Boolean(tax?.vatRegistered),
        vatRateBasisPoints: tax ? decimalPercentageToBasisPoints(tax.vatRate) : 0,
        pricesInclusive: Boolean(tax?.vatRegistered && tax.priceInclusive),
      });
      requirePayableTotal(totals.total);
      const productTaxTotal = allocateAmount(
        tax?.vatRegistered ? calculateVat(subtotal - discount, decimalPercentageToBasisPoints(tax.vatRate), Boolean(tax.priceInclusive)) : 0n,
        lines.map((line, index) => line.baseAmount - discountShares[index]),
      );
      const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
      const createdAt = new Date();
      const expiresAt = getPendingOrderExpiry(createdAt);
      const order = await tx.order.create({ data: {
        orderNumber,
        createdAt, expiresAt,
        checkoutIdempotencyKey: input.idempotencyKey,
        checkoutPayloadHash: payloadHash,
        userId: actor.userId,
        addressId: address.id,
        status: OrderStatus.PENDING_PAYMENT,
        paymentStatus: PaymentStatus.PENDING,
        subtotal: formatKes(subtotal),
        discountAmount: formatKes(discount),
        shippingAmount: formatKes(shippingAmount),
        taxableAmount: formatKes(totals.taxableAmount),
        taxAmount: formatKes(totals.taxAmount),
        taxRateSnapshot: tax?.vatRegistered ? tax.vatRate : "0.00",
        taxInclusive: Boolean(tax?.vatRegistered && tax.priceInclusive),
        taxRegistrationStatusSnapshot: Boolean(tax?.vatRegistered),
        totalAmount: formatKes(totals.total),
        currency: "KES",
        addressSnapshot: {
          recipientName: address.recipientName, phone: address.phone, county: address.county, town: address.town,
          area: address.area, street: address.street, building: address.building, deliveryInstructions: address.deliveryInstructions,
        } satisfies Prisma.InputJsonObject,
        items: { create: lines.map((line, index) => {
          const net = line.baseAmount - discountShares[index];
          const taxAmount = productTaxTotal[index];
          return {
            productId: line.product.id,
            productNameSnapshot: line.product.name,
            skuSnapshot: line.product.sku,
            productTypeSnapshot: line.product.productType,
            stockTrackingEnabledSnapshot: line.product.stockTrackingEnabled,
            quantity: line.quantity,
            unitPrice: line.product.price,
            discountAmount: formatKes(discountShares[index]),
            taxAmount: formatKes(taxAmount),
            totalAmount: formatKes(tax?.vatRegistered && tax.priceInclusive ? net : net + taxAmount),
          };
        }) },
      } });

      const stockLines: StockLine[] = lines.map((line) => ({ productId: line.product.id, quantity: line.quantity, productType: line.product.productType, stockTrackingEnabled: line.product.stockTrackingEnabled }));
      await reserveStockInTransaction(tx, { lines: stockLines, orderId: order.id });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, newStatus: OrderStatus.PENDING_PAYMENT, note: "Order created at checkout" } });
      await tx.shipment.create({ data: { orderId: order.id, courierName: `${shipping.provider} · ${shipping.name}`, shippingCost: shippingAmount.toString(), status: "PENDING" } });
      if (coupon) await tx.couponRedemption.create({ data: { couponId: coupon.id, userId: actor.userId, orderId: order.id, discountAmount: formatKes(discount) } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "CHECKOUT_ORDER_CREATED", entityType: "Order", entityId: order.id, afterData: { orderNumber, totalAmount: formatKes(totals.total), shippingCode: shipping.code } } });
      return { id: order.id, orderNumber: order.orderNumber, expiresAt: expiresAt.toISOString(), currency: "KES", subtotal: formatKes(subtotal), discount: formatKes(discount), shipping: formatKes(shippingAmount), tax: formatKes(totals.taxAmount), total: formatKes(totals.total) };
    });

    return Response.json({ data: { ...created, serverTime: new Date().toISOString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonCheckoutError(error);
  }
}
