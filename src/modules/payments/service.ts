import { createHash, randomBytes } from "node:crypto";
import { OrderStatus, PaymentMethod, PaymentProvider as PaymentProviderKind, PaymentStatus, Prisma, PrismaClient, ProductType } from "@/generated/prisma";
import { consumeReservationInTransaction, releaseStockInTransaction, StockLine } from "../inventory/service";
import { parseKes } from "../orders/money";
import { expireOrderInTransaction } from "../orders/expiration";
import { reservationDeadline } from "../orders/reservation";
import { queueCommerceMail } from "../communications/commerce-mail";
import { IntegrationNotConfiguredError, PaymentProvider, type ProviderPaymentInstruction, VerifiedPaymentEvent } from "./contracts";

function providerKind(name: string): PaymentProviderKind {
  if (name === "MPESA") return PaymentProviderKind.MPESA;
  throw new Error("Unsupported payment provider");
}

const failedPaymentNotice = { title: "Payment not completed", message: "Safaricom did not confirm payment for this checkout. If money was deducted, contact the studio before paying again." };

// All payment paths take the order lock before the payment/inventory rows, as does expiry.
export async function lockOrder(tx: Prisma.TransactionClient, id: string, userId?: string) {
  const owner = userId ? Prisma.sql`AND user_id = ${userId}::uuid` : Prisma.empty;
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT id FROM orders WHERE id = ${id}::uuid ${owner} FOR UPDATE`);
  if (!rows.length) throw new Error("ORDER_NOT_FOUND");
}

/** Creates a pending payment attempt from the server-owned order total, then calls the external provider. */
export async function initiatePayment(client: PrismaClient, provider: PaymentProvider, input: { orderId: string; idempotencyKey: string; userId: string; method: "MPESA" }) {
  const kind = providerKind(provider.name);
  const method = PaymentMethod.MPESA;
  const callbackToken = randomBytes(32).toString("hex");
  let reusedActiveAttempt = false;
  const payment = await client.$transaction(async (tx) => {
    await lockOrder(tx, input.orderId, input.userId);
    const order = await tx.order.findUniqueOrThrow({ where: { id: input.orderId }, select: { id: true, totalAmount: true, currency: true, status: true, paymentStatus: true, createdAt: true, expiresAt: true } });
    const now = new Date();
    if (order.status === "PENDING_PAYMENT" && reservationDeadline(order) <= now) {
      await expireOrderInTransaction(tx, order.id, now);
      return null;
    }
    const payableStatuses: PaymentStatus[] = [PaymentStatus.PENDING, PaymentStatus.FAILED];
    if (order.status !== OrderStatus.PENDING_PAYMENT || !payableStatuses.includes(order.paymentStatus)) throw new Error("ORDER_NOT_PAYABLE");
    if (order.currency !== "KES" || parseKes(order.totalAmount.toFixed(2)) <= 0n) throw new Error("INVALID_ORDER_TOTAL");
    const existing = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (existing.orderId !== order.id || existing.provider !== kind || existing.paymentMethod !== method) throw new Error("IDEMPOTENCY_KEY_REUSED");
      if (existing.status !== "PENDING" && existing.status !== "PROCESSING") throw new Error("PAYMENT_ATTEMPT_NOT_PENDING");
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
      callbackTokenHash: createHash("sha256").update(callbackToken).digest("hex"),
      amount: order.totalAmount,
      currency: order.currency,
      status: PaymentStatus.PENDING,
    } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

  if (!payment) throw new Error("CHECKOUT_EXPIRED");
  if (reusedActiveAttempt && payment.reconciliationIssue) throw new Error(payment.reconciliationIssue === "MPESA_REQUEST_OUTCOME_UNKNOWN" ? payment.reconciliationIssue : "PAYMENT_RECONCILIATION_REQUIRED");
  if (reusedActiveAttempt) return { paymentId: payment.id, status: payment.status, instruction: undefined };
  if (payment.providerReference) return { paymentId: payment.id, status: payment.status, instruction: undefined };
  if (payment.status !== PaymentStatus.PENDING) throw new Error("PAYMENT_ATTEMPT_NOT_PENDING");
  const order = await client.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { orderNumber: true, addressSnapshot: true, expiresAt: true, createdAt: true, status: true, user: { select: { email: true } } } });
  const address = order.addressSnapshot && typeof order.addressSnapshot === "object" && !Array.isArray(order.addressSnapshot) ? order.addressSnapshot as Record<string, unknown> : {};
  const customerPhone = typeof address.phone === "string" ? address.phone : "";
  if (order.status !== "PENDING_PAYMENT" || reservationDeadline(order) <= new Date()) {
    await client.$transaction(tx => expireOrderInTransaction(tx, payment.orderId, new Date()));
    throw new Error("ORDER_NOT_PAYABLE");
  }
  let instruction: ProviderPaymentInstruction;
  try {
    instruction = await provider.initiate({
      orderId: payment.orderId,
      orderNumber: order.orderNumber,
      amount: payment.amount.toFixed(2),
      currency: "KES",
      customerEmail: order.user.email,
      customerPhone,
      callbackToken,
      idempotencyKey: input.idempotencyKey,
    });
  } catch (error) {
    const uncertain = error instanceof Error && error.message === "MPESA_REQUEST_OUTCOME_UNKNOWN";
    await client.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.PENDING },
      data: uncertain ? { reconciliationIssue: "MPESA_REQUEST_OUTCOME_UNKNOWN" } : { status: PaymentStatus.FAILED, failureCode: error instanceof IntegrationNotConfiguredError ? "PROVIDER_NOT_CONFIGURED" : "PROVIDER_INITIATION_FAILED" },
    });
    throw error;
  }
  const stillPayable = await client.$transaction(async tx => {
    await lockOrder(tx, payment.orderId);
    await expireOrderInTransaction(tx, payment.orderId, new Date());
    const current = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { status: true } });
    // The provider may return its reference after the hold was released. Preserve it for reconciliation.
    await tx.payment.update({ where: { id: payment.id }, data: { providerReference: instruction.providerReference, status: current.status === "PENDING_PAYMENT" ? "PROCESSING" : "CANCELLED" } });
    return current.status === "PENDING_PAYMENT";
  });
  if (!stillPayable) throw new Error("ORDER_NOT_PAYABLE");
  return { paymentId: payment.id, status: PaymentStatus.PROCESSING, instruction };
}

/** Applies only an adapter-verified webhook event, with reference/amount checks and DB idempotency. */
export async function applyVerifiedPaymentEvent(client: PrismaClient, provider: PaymentProvider, event: VerifiedPaymentEvent) {
  const kind = providerKind(provider.name);
  return client.$transaction(async (tx) => {
    const reference = await tx.payment.findUnique({ where: { providerReference: event.providerReference }, select: { orderId: true, provider: true } });
    if (!reference || reference.provider !== kind) throw new Error("PAYMENT_REFERENCE_NOT_FOUND");
    await lockOrder(tx, reference.orderId);
    await expireOrderInTransaction(tx, reference.orderId, new Date());
    const payment = await tx.payment.findUnique({ where: { providerReference: event.providerReference }, include: { order: { include: { items: true } } } });
    if (!payment || payment.provider !== kind) throw new Error("PAYMENT_REFERENCE_NOT_FOUND");
    if (payment.reconciliationIssue || payment.callbackReference !== event.providerReference || payment.callbackResultCode === null ||
      (payment.callbackResultCode === 0) !== (event.status === "SUCCEEDED")) throw new Error("PAYMENT_EVIDENCE_CONFLICT");
    if (event.merchantReference && payment.order.orderNumber !== event.merchantReference) throw new Error("PAYMENT_ORDER_REFERENCE_MISMATCH");
    if (payment.currency !== event.currency || payment.order.currency !== event.currency ||
      (event.status === "SUCCEEDED" && (!payment.callbackAmount?.equals(payment.amount) ||
        !payment.amount.equals(payment.order.totalAmount) || parseKes(payment.amount.toFixed(2)) !== parseKes(event.amount)))) throw new Error("PAYMENT_AMOUNT_MISMATCH");
    if (payment.providerEventReference === event.eventId) return { duplicate: true, paymentId: payment.id, status: payment.status };
    await tx.payment.update({ where: { id: payment.id }, data: { nextVerificationAt: null } });
    if (payment.order.status === "CANCELLED") {
      if (event.status === "SUCCEEDED") {
        await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCEEDED", paidAt: event.occurredAt, providerEventReference: event.eventId, providerResponseReference: event.eventId, failureCode: null } });
        await tx.order.update({ where: { id: payment.orderId }, data: { status: "REFUND_PENDING", paymentStatus: "SUCCEEDED", paidAt: event.occurredAt } });
        const reason = "Payment confirmed after stock was released. Do not fulfil; reconcile and refund the customer.";
        await tx.refund.create({ data: { paymentId: payment.id, idempotencyKey: `late-payment:${payment.id}`, amount: payment.amount, status: "PENDING", reason } });
        await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, oldStatus: "CANCELLED", newStatus: "REFUND_PENDING", note: reason } });
        await tx.auditLog.create({ data: { action: "LATE_PAYMENT_REFUND_REQUIRED", entityType: "Payment", entityId: payment.id, afterData: { orderId: payment.orderId, providerReference: event.providerReference } } });
        await queueCommerceMail(tx, `receipt:${payment.id}`, payment.order.userId, payment.orderId);
      } else {
        await tx.payment.update({ where: { id: payment.id }, data: { status: event.status, providerEventReference: event.eventId, providerResponseReference: event.eventId } });
        await queueCommerceMail(tx, `failed-payment:${payment.id}`, payment.order.userId, payment.orderId, failedPaymentNotice);
      }
      return { duplicate: false, paymentId: payment.id, status: event.status };
    }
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
      const updated = await tx.order.updateMany({ where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT, paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING, PaymentStatus.FAILED] } }, data: { status: OrderStatus.CONFIRMED, paymentStatus: PaymentStatus.SUCCEEDED, paidAt: event.occurredAt } });
      if (updated.count !== 1) throw new Error("ORDER_STATE_CONFLICT");
      const stockLines: StockLine[] = payment.order.items.filter((item) => item.productId && item.productTypeSnapshot === ProductType.READY_MADE && item.stockTrackingEnabledSnapshot).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await consumeReservationInTransaction(tx, { lines: stockLines, orderId: payment.orderId });
      await queueCommerceMail(tx, `receipt:${payment.id}`, payment.order.userId, payment.orderId);
      await queueCommerceMail(tx, `studio-order:${payment.orderId}`, undefined, payment.orderId);
    } else {
      await queueCommerceMail(tx, `failed-payment:${payment.id}`, payment.order.userId, payment.orderId, failedPaymentNotice);
      const updated = await tx.order.updateMany({ where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT }, data: { status: OrderStatus.CANCELLED, paymentStatus: nextStatus } });
      if (updated.count !== 1) throw new Error("ORDER_STATE_CONFLICT");
      await tx.couponRedemption.deleteMany({ where: { orderId: payment.orderId } });
      await tx.shipment.updateMany({ where: { orderId: payment.orderId, status: { in: ["PENDING", "READY_FOR_DISPATCH"] } }, data: { status: "CANCELLED" } });
      const stockLines: StockLine[] = payment.order.items.filter((item) => item.productId && item.productTypeSnapshot === ProductType.READY_MADE && item.stockTrackingEnabledSnapshot).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await releaseStockInTransaction(tx, { lines: stockLines, orderId: payment.orderId });
    }

    await tx.orderStatusHistory.create({ data: { orderId: payment.orderId, oldStatus: payment.order.status, newStatus: nextStatus === PaymentStatus.SUCCEEDED ? OrderStatus.CONFIRMED : OrderStatus.CANCELLED, note: `Payment event ${event.eventId}` } });
    return { duplicate: false, paymentId: payment.id, status: nextStatus };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
