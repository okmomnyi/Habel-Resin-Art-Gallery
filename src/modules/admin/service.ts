import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { DiscountType, NotificationType, OrderStatus, PaymentStatus, Prisma, ProductType, QuotationStatus, ReturnReason, ReturnStatus } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { adjustInventoryInTransaction, releaseStockInTransaction, type StockLine } from "@/modules/inventory/service";
import { transitionOrder } from "@/modules/orders/state";
import { recordExternalSale } from "@/modules/external-sales/service";
import { recordManualShipmentInTransaction } from "@/modules/shipping/service";
import { sendIdentityEmail } from "@/modules/identity/notifications";
import { studioLetter } from "@/modules/communications/letter";
import { formatKes, parseKes } from "@/modules/orders/money";
import { calculateCheckoutTotals, decimalPercentageToBasisPoints } from "@/modules/checkout/pricing";
import { calculateVat } from "@/modules/orders/money";
import { getPendingOrderExpiry } from "@/modules/orders/reservation";
import { attemptCommerceMail, queueCommerceMail } from "@/modules/communications/commerce-mail";
import { withPhotos } from "@/modules/storage/customer-submission";
import { requireAdminActor } from "./auth";

export async function listAdminCoupons() {
  await requireAdminActor();
  return prisma.coupon.findMany({
    include: { _count: { select: { redemptions: true } } },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
  });
}

export async function createAdminCoupon(actorId: string, input: {
  code: string; discountType: "PERCENTAGE" | "FIXED_AMOUNT"; discountValue: string; minimumOrderValue?: string;
  maximumDiscount?: string; startAt: string; expiresAt?: string; usageLimit?: number; perCustomerLimit?: number;
}) {
  const coupon = await prisma.$transaction(async (tx) => {
    const created = await tx.coupon.create({ data: {
      code: input.code,
      discountType: input.discountType as DiscountType,
      discountValue: input.discountValue,
      minimumOrderValue: input.minimumOrderValue,
      maximumDiscount: input.maximumDiscount,
      startAt: new Date(input.startAt),
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      usageLimit: input.usageLimit,
      perCustomerLimit: input.perCustomerLimit,
    } });
    await tx.auditLog.create({ data: { actorId, action: "COUPON_CREATED", entityType: "Coupon", entityId: created.id, afterData: { code: created.code, discountType: created.discountType, discountValue: created.discountValue.toFixed(2), startAt: created.startAt.toISOString(), expiresAt: created.expiresAt?.toISOString() ?? null } } });
    return created;
  });
  return coupon;
}

export async function setAdminCouponActive(actorId: string, id: string, isActive: boolean) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.coupon.findUniqueOrThrow({ where: { id }, select: { code: true, isActive: true } });
    const updated = await tx.coupon.update({ where: { id }, data: { isActive } });
    await tx.auditLog.create({ data: { actorId, action: "COUPON_STATUS_CHANGED", entityType: "Coupon", entityId: id, beforeData: before, afterData: { code: updated.code, isActive: updated.isActive } } });
    return updated;
  });
}

export async function dashboardOverview(now = new Date()) {
  await requireAdminActor();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const [paidAll, paidToday, paidMonth, externalAll, externalToday, externalMonth, pendingOrders, dispatchOrders, customRequests, recentOrders, recentExternal, inventory] = await Promise.all([
    prisma.order.aggregate({ where: { paymentStatus: PaymentStatus.SUCCEEDED }, _sum: { totalAmount: true }, _count: true }),
    prisma.order.aggregate({ where: { paymentStatus: PaymentStatus.SUCCEEDED, paidAt: { gte: today } }, _sum: { totalAmount: true }, _count: true }),
    prisma.order.aggregate({ where: { paymentStatus: PaymentStatus.SUCCEEDED, paidAt: { gte: month } }, _sum: { totalAmount: true }, _count: true }),
    prisma.externalSale.aggregate({ _sum: { sellingPriceTotal: true }, _count: true }),
    prisma.externalSale.aggregate({ where: { soldAt: { gte: today } }, _sum: { sellingPriceTotal: true }, _count: true }),
    prisma.externalSale.aggregate({ where: { soldAt: { gte: month } }, _sum: { sellingPriceTotal: true }, _count: true }),
    prisma.order.count({ where: { status: OrderStatus.PENDING_PAYMENT } }),
    prisma.order.count({ where: { status: { in: [OrderStatus.READY_FOR_DISPATCH, OrderStatus.CONFIRMED, OrderStatus.PROCESSING] } } }),
    prisma.customRequest.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW", "NEEDS_INFORMATION"] } } }),
    prisma.order.findMany({ take: 6, orderBy: { createdAt: "desc" }, select: { id: true, orderNumber: true, status: true, totalAmount: true, currency: true, createdAt: true, user: { select: { name: true } } } }),
    prisma.externalSale.findMany({ take: 6, orderBy: { soldAt: "desc" }, select: { id: true, saleReference: true, channel: true, sellingPriceTotal: true, soldAt: true } }),
    prisma.inventory.findMany({ select: { id: true, quantityOnHand: true, quantityReserved: true, lowStockThreshold: true, product: { select: { name: true, sku: true } }, variant: { select: { name: true, sku: true } } } }),
  ]);
  const lowStock = inventory.filter((row) => row.quantityOnHand - row.quantityReserved <= row.lowStockThreshold).slice(0, 8);
  const recent = [
    ...recentOrders.map((row) => ({ kind: "ORDER" as const, id: row.id, ref: row.orderNumber, amount: row.totalAmount.toFixed(2), status: row.status, date: row.createdAt, label: row.user.name })),
    ...recentExternal.map((row) => ({ kind: "EXTERNAL_SALE" as const, id: row.id, ref: row.saleReference, amount: row.sellingPriceTotal.toFixed(2), status: row.channel, date: row.soldAt, label: row.channel })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 8);
  const webRevenue = (paidAll._sum.totalAmount ?? new Prisma.Decimal(0)).plus(externalAll._sum.sellingPriceTotal ?? 0);
  const todayRevenue = (paidToday._sum.totalAmount ?? new Prisma.Decimal(0)).plus(externalToday._sum.sellingPriceTotal ?? 0);
  const monthRevenue = (paidMonth._sum.totalAmount ?? new Prisma.Decimal(0)).plus(externalMonth._sum.sellingPriceTotal ?? 0);
  return {
    revenue: { allTime: webRevenue.toFixed(2), today: todayRevenue.toFixed(2), month: monthRevenue.toFixed(2), definition: "Paid online order totals by paidAt plus recorded external sale totals by soldAt; no unpaid orders included." },
    counts: { paidOrders: paidAll._count, externalSales: externalAll._count, pendingOrders, awaitingDispatch: dispatchOrders, customRequests: customRequests },
    lowStock: lowStock.map((row) => ({ name: row.variant?.name ?? row.product?.name ?? "Archived item", sku: row.variant?.sku ?? row.product?.sku ?? "", available: row.quantityOnHand - row.quantityReserved, threshold: row.lowStockThreshold })),
    recent,
  };
}

export async function listAdminProducts(query?: string) {
  await requireAdminActor();
  return prisma.product.findMany({ where: { ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { sku: { contains: query, mode: "insensitive" as const } }] } : {}) }, include: { category: { select: { name: true } }, inventory: { select: { quantityOnHand: true, quantityReserved: true, lowStockThreshold: true, variantId: true } } }, orderBy: { updatedAt: "desc" }, take: 200 });
}

export async function createProduct(actorId: string, input: {
  name: string; slug: string; description: string; productType: "READY_MADE" | "MADE_TO_ORDER"; price: string; compareAtPrice?: string | null; categoryId?: string | null; sku: string;
  dimensions?: string | null; materials?: string | null; careInstructions?: string | null; preparationDays?: number | null; stockTrackingEnabled: boolean;
  fragile: boolean; packagingInstructions?: string | null; isPublished: boolean; featured: boolean; initialStock: number;
}) {
  const price = formatKes(parseKes(input.price));
  if (input.compareAtPrice && parseKes(input.compareAtPrice) <= parseKes(input.price)) throw new Error("COMPARE_PRICE_MUST_EXCEED_PRICE");
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({ data: {
      name: input.name, slug: input.slug, description: input.description, productType: input.productType as ProductType, price,
      compareAtPrice: input.compareAtPrice ? formatKes(parseKes(input.compareAtPrice)) : null, categoryId: input.categoryId ?? null, sku: input.sku,
      dimensions: input.dimensions ?? null, materials: input.materials ?? null, careInstructions: input.careInstructions ?? null,
      preparationDays: input.preparationDays ?? null, stockTrackingEnabled: input.stockTrackingEnabled,
      fragile: input.fragile, packagingInstructions: input.packagingInstructions ?? null, isPublished: input.isPublished, featured: input.featured,
    } });
    if (product.productType === ProductType.READY_MADE && product.stockTrackingEnabled) {
      await tx.inventory.create({ data: { productId: product.id, quantityOnHand: 0, lowStockThreshold: 1 } });
      if (input.initialStock > 0) await adjustInventoryInTransaction(tx, { productId: product.id, delta: input.initialStock, reason: "Initial stock recorded at product creation", actorId });
    }
    await tx.auditLog.create({ data: { actorId, action: "PRODUCT_CREATED", entityType: "Product", entityId: product.id, afterData: { name: product.name, sku: product.sku, price: product.price.toFixed(2), isPublished: product.isPublished } } });
    return product;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function updateProduct(actorId: string, id: string, data: Prisma.ProductUpdateInput) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.product.findUniqueOrThrow({ where: { id }, include: { inventory: true } });
    const nextType = typeof data.productType === "string" ? data.productType as ProductType : before.productType;
    const nextTracked = typeof data.stockTrackingEnabled === "boolean" ? data.stockTrackingEnabled : before.stockTrackingEnabled;
    if (nextType !== before.productType || nextTracked !== before.stockTrackingEnabled) {
      const hasStock = before.inventory.some((row) => row.quantityOnHand !== 0 || row.quantityReserved !== 0);
      const hasMovement = await tx.inventoryMovement.count({ where: { productId: id } });
      if (hasStock || hasMovement > 0) throw new Error("PRODUCT_INVENTORY_MODEL_LOCKED_AFTER_MOVEMENTS");
    }
    const updated = await tx.product.update({ where: { id }, data });
    if (updated.productType === ProductType.READY_MADE && updated.stockTrackingEnabled) {
      const baseStock = before.inventory.find((row) => row.variantId === null);
      if (!baseStock) await tx.inventory.create({ data: { productId: id, quantityOnHand: 0 } });
    }
    await tx.auditLog.create({ data: { actorId, action: "PRODUCT_UPDATED", entityType: "Product", entityId: id, beforeData: { name: before.name, price: before.price.toFixed(2), isPublished: before.isPublished, productType: before.productType, stockTrackingEnabled: before.stockTrackingEnabled }, afterData: { name: updated.name, price: updated.price.toFixed(2), isPublished: updated.isPublished, productType: updated.productType, stockTrackingEnabled: updated.stockTrackingEnabled } } });
    return updated;
  });
}

export async function archiveProduct(actorId: string, id: string) {
  return updateProduct(actorId, id, { isPublished: false, deletedAt: new Date() });
}

export async function restoreProduct(actorId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.product.findUniqueOrThrow({ where: { id }, select: { name: true, slug: true, isPublished: true, deletedAt: true } });
    if (!before.deletedAt) throw new Error("PRODUCT_NOT_ARCHIVED");
    const product = await tx.product.update({ where: { id }, data: { deletedAt: null, isPublished: false } });
    await tx.auditLog.create({ data: { actorId, action: "PRODUCT_RESTORED", entityType: "Product", entityId: id, beforeData: before, afterData: { name: product.name, slug: product.slug, isPublished: product.isPublished, deletedAt: null } } });
    return product;
  });
}

export async function listAdminCategories() {
  await requireAdminActor();
  return prisma.category.findMany({ include: { _count: { select: { products: true } } }, orderBy: [{ displayOrder: "asc" }, { name: "asc" }] });
}

export async function createCategory(actorId: string, input: { name: string; slug: string; description?: string; imageAlt?: string; displayOrder: number; isActive: boolean }) {
  return prisma.$transaction(async (tx) => {
    const category = await tx.category.create({ data: input });
    await tx.auditLog.create({ data: { actorId, action: "CATEGORY_CREATED", entityType: "Category", entityId: category.id, afterData: { name: category.name, slug: category.slug } } });
    return category;
  });
}

export async function updateCategory(actorId: string, id: string, data: Prisma.CategoryUpdateInput) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.category.findUniqueOrThrow({ where: { id }, select: { name: true, slug: true, isActive: true } });
    const category = await tx.category.update({ where: { id }, data });
    await tx.auditLog.create({ data: { actorId, action: "CATEGORY_UPDATED", entityType: "Category", entityId: id, beforeData: before, afterData: { name: category.name, slug: category.slug, isActive: category.isActive } } });
    return category;
  });
}

export async function adjustProductStock(actorId: string, productId: string, input: { delta: number; reason: string; variantId?: string | null }) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { id: true, productType: true, stockTrackingEnabled: true } });
    if (product.productType !== ProductType.READY_MADE || !product.stockTrackingEnabled) throw new Error("PRODUCT_NOT_STOCK_TRACKED");
    if (input.variantId) {
      const variant = await tx.productVariant.findFirst({ where: { id: input.variantId, productId }, select: { id: true } });
      if (!variant) throw new Error("VARIANT_NOT_FOUND");
      await tx.inventory.upsert({ where: { variantId: variant.id }, create: { variantId: variant.id, quantityOnHand: 0 }, update: {} });
    } else {
      await tx.inventory.upsert({ where: { productId }, create: { productId, quantityOnHand: 0 }, update: {} });
    }
    await adjustInventoryInTransaction(tx, { productId, variantId: input.variantId, delta: input.delta, reason: input.reason, actorId });
    await tx.auditLog.create({ data: { actorId, action: "INVENTORY_ADJUSTED", entityType: "Product", entityId: productId, afterData: { delta: input.delta, reason: input.reason, variantId: input.variantId ?? null } } });
    return tx.inventory.findFirstOrThrow({ where: input.variantId ? { variantId: input.variantId } : { productId } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function recordAdminExternalSale(actorId: string, idempotencyKey: string, input: Parameters<typeof recordExternalSale>[1]) {
  if (actorId !== input.createdById || idempotencyKey !== input.idempotencyKey) throw new Error("SALE_ACTOR_OR_KEY_MISMATCH");
  return recordExternalSale(prisma, input);
}

export async function listAdminOrders(query?: string, status?: OrderStatus) {
  await requireAdminActor();
  return prisma.order.findMany({ where: { ...(status ? { status } : {}), ...(query ? { OR: [{ orderNumber: { contains: query, mode: "insensitive" as const } }, { user: { name: { contains: query, mode: "insensitive" as const } } }] } : {}) }, include: { user: { select: { name: true, email: true, phone: true } }, items: true, payments: { orderBy: { createdAt: "desc" }, take: 1 }, shipments: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { createdAt: "desc" }, take: 200 });
}

export async function getAdminOrder(id: string) {
  await requireAdminActor();
  return prisma.order.findUnique({ where: { id }, include: { user: { select: { name: true, email: true, phone: true } }, quotation: { select: { customRequest: { select: { trackingNumber: true } } } }, notifications: { where: { provider: "commerce-brevo", notificationType: "PAYMENT_CONFIRMATION" }, select: { id: true }, take: 1 }, address: true, items: true, payments: { orderBy: { createdAt: "desc" } }, shipments: { orderBy: { createdAt: "desc" } }, statusHistory: { orderBy: { createdAt: "desc" } } } });
}

export async function updateAdminOrderStatus(actorId: string, id: string, next: OrderStatus, note?: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (next === OrderStatus.CONFIRMED) throw new Error("ONLY_VERIFIED_PAYMENT_CAN_CONFIRM_ORDER");
    transitionOrder(order.status as never, next as never);
    if (next === OrderStatus.CANCELLED && order.paymentStatus === PaymentStatus.SUCCEEDED) throw new Error("PAID_ORDER_REQUIRES_REFUND_WORKFLOW");
    const updated = await tx.order.updateMany({ where: { id, status: order.status, paymentStatus: order.paymentStatus }, data: { status: next, ...(next === OrderStatus.CANCELLED ? { paymentStatus: PaymentStatus.CANCELLED } : {}) } });
    if (!updated.count) throw new Error("ORDER_STATE_CONFLICT");
    if (next === OrderStatus.CANCELLED) {
      const stockLines: StockLine[] = order.items.filter((item) => item.productId && item.productTypeSnapshot === ProductType.READY_MADE && item.stockTrackingEnabledSnapshot).map((item) => ({ productId: item.productId!, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot }));
      await releaseStockInTransaction(tx, { lines: stockLines, orderId: id, actorId });
      await tx.couponRedemption.deleteMany({ where: { orderId: id } });
      await tx.shipment.updateMany({ where: { orderId: id, status: { in: ["PENDING", "READY_FOR_DISPATCH"] } }, data: { status: "CANCELLED" } });
    }
    await tx.orderStatusHistory.create({ data: { orderId: id, oldStatus: order.status, newStatus: next, changedById: actorId, note } });
    await tx.auditLog.create({ data: { actorId, action: "ORDER_STATUS_CHANGED", entityType: "Order", entityId: id, beforeData: { status: order.status }, afterData: { status: next, note } } });
    return tx.order.findUniqueOrThrow({ where: { id } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function saveAdminManualShipment(actorId: string, orderId: string, input: Parameters<typeof recordManualShipmentInTransaction>[1]["record"], shipmentId?: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
    if (order.status === "CANCELLED" || order.status === "REFUND_PENDING" || order.status === "REFUNDED") throw new Error("ORDER_CLOSED");
    const shipment = await recordManualShipmentInTransaction(tx, { actorId, orderId, shipmentId, record: input });
    const impliedOrderStatus = shipment.status === "DISPATCHED" ? OrderStatus.DISPATCHED : shipment.status === "DELIVERED" ? OrderStatus.DELIVERED : undefined;
    if (impliedOrderStatus && order.status !== impliedOrderStatus) {
      transitionOrder(order.status as never, impliedOrderStatus as never);
      const updated = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { status: impliedOrderStatus } });
      if (updated.count !== 1) throw new Error("ORDER_STATE_CONFLICT");
      await tx.orderStatusHistory.create({ data: { orderId, oldStatus: order.status, newStatus: impliedOrderStatus, changedById: actorId, note: `Shipment updated to ${shipment.status}` } });
      await tx.auditLog.create({ data: { actorId, action: "ORDER_STATUS_CHANGED_BY_SHIPMENT", entityType: "Order", entityId: orderId, beforeData: { status: order.status }, afterData: { status: impliedOrderStatus } } });
    }
    return shipment;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function listAdminCustomRequests(trackingNumber?: string) {
  await requireAdminActor();
  return prisma.customRequest.findMany({ where: { trackingNumber }, include: { user: { select: { name: true, email: true } }, attachments: { select: { id: true } }, quotations: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" }, take: 200 });
}

export async function setCustomRequestStatus(actorId: string, id: string, status: "UNDER_REVIEW" | "NEEDS_INFORMATION" | "CANCELLED" | "DECLINED", note?: string) {
  const reason = note?.trim();
  if (status === "DECLINED" && (!reason || reason.length < 5 || reason.length > 500)) throw new Error("CUSTOM_REJECTION_REASON_REQUIRED");
  const updated = await prisma.$transaction(async tx => {
    const request = await tx.customRequest.findUniqueOrThrow({ where: { id } });
    if (["CANCELLED", "DECLINED", "ACCEPTED", "EXPIRED", "CONVERTED"].includes(request.status)) throw new Error("CUSTOM_REQUEST_CLOSED");
    const changed = await tx.customRequest.updateMany({ where: { id, status: request.status }, data: { status, ...(status === "DECLINED" ? { rejectionReason: reason } : {}) } });
    if (!changed.count) throw new Error("CUSTOM_REQUEST_CONFLICT");
    if (status === "DECLINED" || status === "CANCELLED") await tx.quotation.updateMany({ where: { customRequestId: id, status: { in: ["DRAFT", "SENT"] } }, data: { status: "CANCELLED" } });
    if (status === "DECLINED") await queueCommerceMail(tx, `art-declined:${id}`, request.userId);
    await tx.auditLog.create({ data: { actorId, action: "CUSTOM_REQUEST_STATUS_CHANGED", entityType: "CustomRequest", entityId: id, beforeData: { status: request.status }, afterData: { status, note: reason } } });
    return tx.customRequest.findUniqueOrThrow({ where: { id } });
  });
  return { updated, emailDelivery: status === "DECLINED" ? await attemptCommerceMail(`art-declined:${id}`) : undefined };
}

export async function issueQuotation(actorId: string, id: string, input: { description: string; amount: string; deliveryAmount: string; preparationDays: number; deliveryTerms: string; specialConditions?: string; expiresAt: Date }) {
  if (input.expiresAt <= new Date()) throw new Error("QUOTATION_EXPIRY_MUST_BE_IN_FUTURE");
  if (parseKes(input.amount) <= 0n) throw new Error("QUOTATION_AMOUNT_MUST_BE_POSITIVE");
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.customRequest.findUniqueOrThrow({ where: { id }, include: { user: { select: { email: true, name: true, id: true } } } });
    const open = await tx.customRequest.updateMany({ where: { id, status: { in: ["SUBMITTED", "UNDER_REVIEW", "NEEDS_INFORMATION", "QUOTED"] } }, data: { status: "QUOTED" } });
    if (!open.count) throw new Error("CUSTOM_REQUEST_CLOSED");
    const quotation = await tx.quotation.create({ data: { customRequestId: id, description: input.description, amount: formatKes(parseKes(input.amount)), deliveryAmount: formatKes(parseKes(input.deliveryAmount)), currency: "KES", preparationDays: input.preparationDays, deliveryTerms: input.deliveryTerms, specialConditions: input.specialConditions, expiresAt: input.expiresAt, status: QuotationStatus.SENT, sentAt: new Date(), createdById: actorId } });
    await tx.auditLog.create({ data: { actorId, action: "QUOTATION_SENT", entityType: "Quotation", entityId: quotation.id, afterData: { customRequestId: id, amount: quotation.amount.toFixed(2), expiresAt: quotation.expiresAt.toISOString() } } });
    return { quotation, user: request.user, trackingNumber: request.trackingNumber };
  });
  const url = `${process.env.APP_URL || "http://localhost:3000"}/account?section=commissions&tracking=${result.trackingNumber}`;
  await sendIdentityEmail({ userId: result.user.id, to: result.user.email, type: NotificationType.QUOTATION_NOTIFICATION, subject: `Artwork quotation · ${result.trackingNumber}`,
    ...studioLetter({ title: "Your artwork quotation is ready", paragraphs: [`Hello ${result.user.name},`, `The studio has priced your request ${result.trackingNumber}. Artwork: KSh ${result.quotation.amount.toFixed(2)}. Delivery: KSh ${result.quotation.deliveryAmount.toFixed(2)}.`, "Review the scope, timing and terms in your account. An invoice is issued only if you accept."], action: { label: "Review quotation", url } }) });
  return result.quotation;
}

export async function answerQuotation(customerId: string, quotationId: string, accept: boolean) {
  const result = await prisma.$transaction(async (tx) => {
    const quotation = await tx.quotation.findUnique({ where: { id: quotationId }, include: { customRequest: true, order: { select: { id: true, orderNumber: true, totalAmount: true, currency: true } } } });
    if (!quotation || quotation.customRequest.userId !== customerId) throw new Error("QUOTATION_NOT_FOUND");
    if (quotation.status === QuotationStatus.ACCEPTED && quotation.order) {
      if (accept) await queueCommerceMail(tx, `invoice:${quotation.order.id}`, customerId, quotation.order.id);
      return { id: quotation.id, status: QuotationStatus.ACCEPTED, orderId: quotation.order.id, orderNumber: quotation.order.orderNumber, totalAmount: quotation.order.totalAmount.toFixed(2), currency: quotation.order.currency };
    }
    if (quotation.status !== QuotationStatus.SENT || quotation.expiresAt <= new Date() || ["DECLINED", "CANCELLED", "CONVERTED", "EXPIRED"].includes(quotation.customRequest.status)) throw new Error("QUOTATION_UNAVAILABLE");
    const next = accept ? QuotationStatus.ACCEPTED : QuotationStatus.DECLINED;
    if (!accept) {
      await tx.quotation.update({ where: { id: quotation.id }, data: { status: next, respondedAt: new Date() } });
      await tx.customRequest.update({ where: { id: quotation.customRequestId }, data: { status: "DECLINED" } });
      await tx.auditLog.create({ data: { actorId: customerId, action: "QUOTATION_DECLINED", entityType: "Quotation", entityId: quotation.id } });
      return { id: quotation.id, status: next, orderId: null, orderNumber: null, totalAmount: null, currency: "KES" };
    }

    const address = await tx.address.findFirst({ where: { userId: customerId, isDefault: true } });
    if (!address) throw new Error("DEFAULT_ADDRESS_REQUIRED");
    const tax = await tx.taxConfiguration.findFirst({ where: { effectiveFrom: { lte: new Date() }, OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" } });
    const artwork = parseKes(quotation.amount.toFixed(2));
    const delivery = parseKes(quotation.deliveryAmount.toFixed(2));
    const rate = tax?.vatRegistered ? decimalPercentageToBasisPoints(tax.vatRate) : 0;
    const inclusive = Boolean(tax?.vatRegistered && tax.priceInclusive);
    const totals = calculateCheckoutTotals({ subtotal: artwork, discount: 0n, shipping: delivery, vatRegistered: Boolean(tax?.vatRegistered), vatRateBasisPoints: rate, pricesInclusive: inclusive });
    const itemTax = tax?.vatRegistered ? calculateVat(artwork, rate, inclusive) : 0n;
    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const order = await tx.order.create({ data: {
      orderNumber, checkoutIdempotencyKey: `quotation:${quotation.id}`,
      checkoutPayloadHash: createHash("sha256").update(`${quotation.id}:${customerId}:${address.id}`).digest("hex"),
      quotationId: quotation.id, userId: customerId, addressId: address.id,
      status: OrderStatus.PENDING_PAYMENT, paymentStatus: PaymentStatus.PENDING,
      expiresAt: getPendingOrderExpiry(),
      subtotal: formatKes(artwork), discountAmount: "0.00", shippingAmount: formatKes(delivery),
      taxableAmount: formatKes(totals.taxableAmount), taxAmount: formatKes(totals.taxAmount), taxRateSnapshot: tax?.vatRegistered ? tax.vatRate : "0.00",
      taxInclusive: inclusive, taxRegistrationStatusSnapshot: Boolean(tax?.vatRegistered), totalAmount: formatKes(totals.total), currency: "KES",
      notes: `Custom artwork quotation ${quotation.id}. Preparation: ${quotation.preparationDays} days. Delivery: ${quotation.deliveryTerms}`,
      addressSnapshot: { recipientName: address.recipientName, phone: address.phone, county: address.county, town: address.town, area: address.area, street: address.street, building: address.building, deliveryInstructions: address.deliveryInstructions } satisfies Prisma.InputJsonObject,
      items: { create: { productNameSnapshot: quotation.description, skuSnapshot: `CUSTOM-${quotation.id.slice(0, 8).toUpperCase()}`, productTypeSnapshot: ProductType.MADE_TO_ORDER, stockTrackingEnabledSnapshot: false, quantity: 1, unitPrice: formatKes(artwork), discountAmount: "0.00", taxAmount: formatKes(itemTax), totalAmount: formatKes(inclusive ? artwork : artwork + itemTax) } },
      shipments: { create: { courierName: "Courier booking pending", shippingCost: formatKes(delivery), status: "PENDING" } },
      statusHistory: { create: { newStatus: OrderStatus.PENDING_PAYMENT, note: `Created from accepted quotation ${quotation.id}` } },
    } });
    await tx.quotation.update({ where: { id: quotation.id }, data: { status: next, respondedAt: new Date() } });
    await tx.customRequest.update({ where: { id: quotation.customRequestId }, data: { status: "CONVERTED" } });
    await tx.auditLog.create({ data: { actorId: customerId, action: "QUOTATION_ACCEPTED_ORDER_CREATED", entityType: "Quotation", entityId: quotation.id, afterData: { orderId: order.id, orderNumber, totalAmount: order.totalAmount.toFixed(2) } } });
    await queueCommerceMail(tx, `invoice:${order.id}`, customerId, order.id);
    return { id: quotation.id, status: next, orderId: order.id, orderNumber: order.orderNumber, totalAmount: order.totalAmount.toFixed(2), currency: order.currency };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (accept && result.orderId) await attemptCommerceMail(`invoice:${result.orderId}`);
  return result;
}

export async function createCustomRequest(customerId: string, input: {
  artworkType: string; description: string; preferredDimensions?: string; preferredColours?: string; budgetMin?: string; budgetMax?: string; deliveryLocation: string; additionalNotes?: string;
}, photos: File[] = []) {
  if (input.budgetMin && input.budgetMax && parseKes(input.budgetMin) > parseKes(input.budgetMax)) throw new Error("BUDGET_RANGE_INVALID");
  const request = await withPhotos("commission", photos, attachments => prisma.$transaction(async tx => {
    const record = await tx.customRequest.create({ data: { userId: customerId, artworkType: input.artworkType, description: input.description, preferredDimensions: input.preferredDimensions, preferredColours: input.preferredColours, budgetMin: input.budgetMin ? formatKes(parseKes(input.budgetMin)) : null, budgetMax: input.budgetMax ? formatKes(parseKes(input.budgetMax)) : null, deliveryLocation: input.deliveryLocation, additionalNotes: input.additionalNotes, attachments: { create: attachments } } });
    await queueCommerceMail(tx, `art-received:${record.id}`, customerId);
    return record;
  }));
  return { ...request, emailDelivery: await attemptCommerceMail(`art-received:${request.id}`) };
}

export async function createCustomerReturn(customerId: string, input: { orderId: string; reason: ReturnReason; description: string }, photos: File[] = []) {
  if (photos.length) {
    const eligible = await prisma.order.findFirst({ where: { id: input.orderId, userId: customerId }, select: { status: true } });
    if (!eligible) throw new Error("ORDER_NOT_FOUND");
    if (eligible.status !== "DELIVERED") throw new Error("RETURN_REQUIRES_DELIVERED_ORDER");
  }
  return withPhotos("return", photos, attachments => prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: input.orderId, userId: customerId }, select: { id: true, orderNumber: true, status: true } });
    if (!order) throw new Error("ORDER_NOT_FOUND");
    if (order.status !== OrderStatus.DELIVERED) throw new Error("RETURN_REQUIRES_DELIVERED_ORDER");
    const request = await tx.returnRequest.create({ data: { orderId: order.id, userId: customerId, reason: input.reason, description: input.description, attachments: { create: attachments } } });
    await tx.auditLog.create({ data: { actorId: customerId, action: "CUSTOMER_RETURN_REQUESTED", entityType: "ReturnRequest", entityId: request.id, afterData: { orderNumber: order.orderNumber, reason: request.reason } } });
    return request;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

export async function listAdminReturns() {
  await requireAdminActor();
  return prisma.returnRequest.findMany({ include: { user: { select: { name: true, email: true } }, attachments: { select: { id: true } }, order: { select: { orderNumber: true, status: true, totalAmount: true, currency: true } } }, orderBy: { submittedAt: "desc" }, take: 200 });
}

export async function resolveAdminReturn(actorId: string, id: string, input: { status: string; decision?: string; resolution?: string; refundAmount?: string; refundSentConfirmed?: boolean }) {
  const next = input.status as ReturnStatus;
  return prisma.$transaction(async (tx) => {
    const current = await tx.returnRequest.findUniqueOrThrow({ where: { id } });
    const allowed: Record<ReturnStatus, readonly ReturnStatus[]> = {
      SUBMITTED: [ReturnStatus.UNDER_REVIEW, ReturnStatus.NEEDS_INFORMATION, ReturnStatus.APPROVED, ReturnStatus.REJECTED],
      UNDER_REVIEW: [ReturnStatus.NEEDS_INFORMATION, ReturnStatus.APPROVED, ReturnStatus.REJECTED],
      NEEDS_INFORMATION: [ReturnStatus.UNDER_REVIEW, ReturnStatus.APPROVED, ReturnStatus.REJECTED],
      APPROVED: [ReturnStatus.REPLACEMENT_ARRANGED, ReturnStatus.REFUND_RECORDED, ReturnStatus.RESOLVED],
      REPLACEMENT_ARRANGED: [ReturnStatus.RESOLVED], REJECTED: [ReturnStatus.RESOLVED], REFUND_RECORDED: [], RESOLVED: [],
    };
    const manualRefundKey = `manual-return:${id}`;
    if (current.status === ReturnStatus.REFUND_RECORDED && next === ReturnStatus.REFUND_RECORDED) {
      const existing = await tx.refund.findUnique({ where: { idempotencyKey: manualRefundKey } });
      if (!existing) throw new Error("REFUND_LEDGER_MISSING");
      return current;
    }
    if (!allowed[current.status].includes(next)) throw new Error(`INVALID_RETURN_TRANSITION:${current.status}:${next}`);
    if (next === ReturnStatus.REFUND_RECORDED && (!input.refundAmount || !input.resolution?.trim())) throw new Error("MANUAL_REFUND_REFERENCE_REQUIRED");
    if (next === ReturnStatus.REFUND_RECORDED) {
      if (!input.refundSentConfirmed) throw new Error("MANUAL_REFUND_CONFIRMATION_REQUIRED");
      const manualReference = input.resolution?.trim();
      if (!manualReference || !input.refundAmount) throw new Error("MANUAL_REFUND_REFERENCE_REQUIRED");
      const payments = await tx.payment.findMany({ where: { orderId: current.orderId, status: { in: [PaymentStatus.SUCCEEDED, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED] } }, include: { refunds: { select: { amount: true, status: true } } }, orderBy: { paidAt: "asc" } });
      if (!payments.length) throw new Error("SUCCEEDED_PAYMENT_REQUIRED_FOR_REFUND");
      const requestedAmount = parseKes(input.refundAmount!);
      if (requestedAmount <= 0n) throw new Error("REFUND_AMOUNT_MUST_BE_POSITIVE");
      const totalPaid = payments.reduce((total, payment) => total + parseKes(payment.amount.toFixed(2)), 0n);
      const existingRefunds = payments.flatMap((payment) => payment.refunds).filter((refund) => ["SUCCEEDED", "MANUAL_RECORDED"].includes(refund.status)).reduce((total, refund) => total + parseKes(refund.amount.toFixed(2)), 0n);
      if (existingRefunds + requestedAmount > totalPaid) throw new Error("REFUND_EXCEEDS_PAID_AMOUNT");
      const payment = payments.find((candidate) => {
        const already = candidate.refunds.filter((refund) => ["SUCCEEDED", "MANUAL_RECORDED"].includes(refund.status)).reduce((total, refund) => total + parseKes(refund.amount.toFixed(2)), 0n);
        return already + requestedAmount <= parseKes(candidate.amount.toFixed(2));
      });
      if (!payment) throw new Error("REFUND_EXCEEDS_PAID_AMOUNT");
      await tx.refund.create({ data: { paymentId: payment.id, idempotencyKey: manualRefundKey, amount: formatKes(requestedAmount), status: "MANUAL_RECORDED", reason: `Operator confirmed manual refund for return ${id}. Reference: ${manualReference}` } });
      const paymentRefunds = payment.refunds.filter((refund) => ["SUCCEEDED", "MANUAL_RECORDED"].includes(refund.status)).reduce((total, refund) => total + parseKes(refund.amount.toFixed(2)), 0n) + requestedAmount;
      await tx.payment.update({ where: { id: payment.id }, data: { status: paymentRefunds >= parseKes(payment.amount.toFixed(2)) ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED } });
      const orderRefunded = existingRefunds + requestedAmount >= totalPaid;
      const order = await tx.order.findUniqueOrThrow({ where: { id: current.orderId }, select: { status: true, paymentStatus: true } });
      const orderStatus = orderRefunded ? OrderStatus.REFUNDED : OrderStatus.REFUND_PENDING;
      const paymentStatus = orderRefunded ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;
      await tx.order.update({ where: { id: current.orderId }, data: { status: orderStatus, paymentStatus } });
      await tx.orderStatusHistory.create({ data: { orderId: current.orderId, oldStatus: order.status, newStatus: orderStatus, changedById: actorId, note: `Manual refund recorded for return ${id}` } });
    }
    const updated = await tx.returnRequest.update({ where: { id }, data: {
      status: next, administratorDecision: input.decision?.trim() || null, resolution: input.resolution?.trim() || null,
      refundAmount: input.refundAmount ? formatKes(parseKes(input.refundAmount)) : undefined,
      resolvedAt: next === ReturnStatus.REFUND_RECORDED || next === ReturnStatus.RESOLVED ? new Date() : null,
    } });
    await tx.auditLog.create({ data: { actorId, action: "RETURN_REQUEST_RESOLVED", entityType: "ReturnRequest", entityId: id, beforeData: { status: current.status }, afterData: { status: next, decision: input.decision ?? null, resolution: input.resolution ?? null, refundAmount: input.refundAmount ?? null, providerRefundExecuted: false } } });
    return updated;
  });
}
