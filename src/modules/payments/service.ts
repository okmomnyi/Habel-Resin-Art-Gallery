import { OrderStatus, PaymentMethod, PaymentProvider as PaymentProviderKind, PaymentStatus, Prisma, PrismaClient, ProductType } from "@/generated/prisma";
import { consumeReservationInTransaction, releaseStockInTransaction, StockLine } from "../inventory/service";
import { parseKes } from "../orders/money";
import { IntegrationNotConfiguredError, PaymentProvider, VerifiedPaymentEvent } from "./contracts";

function providerKind(name: string): PaymentProviderKind {
  if (name === "MPESA") return PaymentProviderKind.MPESA;
  throw new Error("Unsupported payment provider");
}

/** Creates a pending payment attempt from the server-owned order total, then calls the external provider. */
export async function initiatePayment(client: PrismaClient, provider: PaymentProvider, input: { orderId: string; idempotencyKey: string; userId: string; method: "MPESA" }) {
  const kind = providerKind(provider.name);
  const method = PaymentMethod.MPESA;
  let reusedActiveAttempt = false;
  const payment = await client.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: input.orderId, userId: input.userId }, select: { id: true, orderNumber: true, totalAmount: true, currency: true, status: true, paymentStatus: true } });
    if (!order) throw new Error("ORDER_NOT_FOUND");
    const payableStatuses: PaymentStatus[] = [PaymentStatus.PENDING, PaymentStatus.FAILED];
    if (order.status !== OrderStatus.PENDING_PAYMENT || !payableStatuses.includes(order.paymentStatus)) throw new Error("ORDER_NOT_PAYABLE");
    if (order.currency !== "KES" || parseKes(order.totalAmount.toFixed(2)) <= 0n) throw new Error("INVALID_ORDER_TOTAL");
    const existing = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (existing.orderId !== order.id || existing.provider !== kind || existing.paymentMethod !== method) throw new Error("IDEMPOTENCY_KEY_REUSED");
      reusedActiveAttempt = true;
      return existing;
    }
    const activeAttempt = await tx.payment.findFirst({ where: { orderId: order.id, provider: kind, paymentMethod: method, status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } } });
    if (activeAttempt) {
      reusedActiveAttempt = true;
      return activeAttempt;
    }
    return tx.payment.create({ data: {
      orderId: order.id,
      provider: kind,
      paymentMethod: method,
      idempotencyKey: input.idempotencyKey,
      amount: order.totalAmount,
      currency: order.currency,
      status: PaymentStatus.PENDING,
    } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  if (reusedActiveAttempt) return { paymentId: payment.id, status: payment.status, instruction: undefined };
  if (payment.providerReference) return { paymentId: payment.id, status: payment.status, instruction: undefined };
  if (payment.status !== PaymentStatus.PENDING) throw new Error("PAYMENT_ATTEMPT_NOT_PENDING");
  const order = await client.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { orderNumber: true, addressSnapshot: true, user: { select: { email: true } } } });
  const address = order.addressSnapshot && typeof order.addressSnapshot === "object" && !Array.isArray(order.addressSnapshot) ? order.addressSnapshot as Record<string, unknown> : {};
  const customerPhone = typeof address.phone === "string" ? address.phone : "";
  try {
    const instruction = await provider.initiate({
      orderId: payment.orderId,
      orderNumber: order.orderNumber,
      amount: payment.amount.toFixed(2),
      currency: "KES",
      customerEmail: order.user.email,
      customerPhone,
      idempotencyKey: input.idempotencyKey,
    });
    await client.payment.update({ where: { id: payment.id }, data: { providerReference: instruction.providerReference, status: PaymentStatus.PROCESSING } });
    return { paymentId: payment.id, status: PaymentStatus.PROCESSING, instruction };
  } catch (error) {
    await client.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED, failureCode: error instanceof IntegrationNotConfiguredError ? "PROVIDER_NOT_CONFIGURED" : "PROVIDER_INITIATION_FAILED" },
    });
    throw error;
  }
}

/** Applies only an adapter-verified webhook event, with reference/amount checks and DB idempotency. */
export async function applyVerifiedPaymentEvent(client: PrismaClient, provider: PaymentProvider, event: VerifiedPaymentEvent) {
  const kind = providerKind(provider.name);
  return client.$transaction(async (tx) => {
    const duplicate = await tx.payment.findFirst({ where: { providerEventReference: event.eventId }, select: { id: true, status: true } });
    if (duplicate) return { duplicate: true, paymentId: duplicate.id, status: duplicate.status };

    const payment = await tx.payment.findUnique({ where: { providerReference: event.providerReference }, include: { order: { include: { items: true } } } });
    if (!payment || payment.provider !== kind) throw new Error("PAYMENT_REFERENCE_NOT_FOUND");
    if (event.merchantReference && payment.order.orderNumber !== event.merchantReference) throw new Error("PAYMENT_ORDER_REFERENCE_MISMATCH");
    if (payment.currency !== event.currency || (event.amount !== undefined && parseKes(payment.amount.toFixed(2)) !== parseKes(event.amount))) throw new Error("PAYMENT_AMOUNT_MISMATCH");
    const activeStatuses: PaymentStatus[] = [PaymentStatus.PENDING, PaymentStatus.PROCESSING];
    if (!activeStatuses.includes(payment.status)) {
      if (payment.status === (event.status as PaymentStatus)) return { duplicate: true, paymentId: payment.id, status: payment.status };
      throw new Error("PAYMENT_ALREADY_FINAL");
    }

    const nextStatus = event.status as PaymentStatus;
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
      data: { status: nextStatus, providerEventReference: event.eventId, providerResponseReference: event.eventId, paidAt: nextStatus === PaymentStatus.SUCCEEDED ? event.occurredAt : undefined },
    });
    if (changed.count !== 1) throw new Error("PAYMENT_STATE_CONFLICT");

    if (nextStatus === PaymentStatus.SUCCEEDED) {
      if (payment.order.status !== OrderStatus.PENDING_PAYMENT || payment.order.paymentStatus === PaymentStatus.SUCCEEDED) throw new Error("ORDER_STATE_CONFLICT");
      const updated = await tx.order.updateMany({ where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT, paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] } }, data: { status: OrderStatus.CONFIRMED, paymentStatus: PaymentStatus.SUCCEEDED, paidAt: event.occurredAt } });
      if (updated.count !== 1) throw new Error("ORDER_STATE_CONFLICT");
      const stockLines: StockLine[] = payment.order.items.filter((item) => item.productId && item.productTypeSnapshot === ProductType.READY_MADE && item.stockTrackingEnabledSnapshot).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await consumeReservationInTransaction(tx, { lines: stockLines, orderId: payment.orderId });
    } else {
      const updated = await tx.order.updateMany({ where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT }, data: { status: OrderStatus.CANCELLED, paymentStatus: nextStatus } });
      if (updated.count !== 1) throw new Error("ORDER_STATE_CONFLICT");
      await tx.couponRedemption.deleteMany({ where: { orderId: payment.orderId } });
      const stockLines: StockLine[] = payment.order.items.filter((item) => item.productId && item.productTypeSnapshot === ProductType.READY_MADE && item.stockTrackingEnabledSnapshot).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await releaseStockInTransaction(tx, { lines: stockLines, orderId: payment.orderId });
    }

    await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, oldStatus: payment.order.status, newStatus: nextStatus === PaymentStatus.SUCCEEDED ? OrderStatus.CONFIRMED : OrderStatus.CANCELLED, note: `Payment event ${event.eventId}` } });
    return { duplicate: false, paymentId: payment.id, status: nextStatus };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
