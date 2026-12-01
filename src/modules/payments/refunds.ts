import "server-only";
import { PaymentStatus, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { formatKes, parseKes } from "@/modules/orders/money";
import { lockOrder } from "./service";
import { queueCommerceMail } from "@/modules/communications/commerce-mail";

type RefundCase = { kind: "return"; returnId: string; amount: string } | { kind: "late"; refundId: string };
const completed = (status: string) => status === "MANUAL_RECORDED" || status === "SUCCEEDED";

/** Callers hold the order lock before reading either the return case or the refundable balance. */
export async function recordManualRefund(tx: Prisma.TransactionClient, actorId: string, orderId: string, reference: string, target: RefundCase) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true, userId: true } });
  const payments = await tx.payment.findMany({ where: { orderId, provider: "MPESA", status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] } },
    include: { refunds: true }, orderBy: { paidAt: "asc" } });
  const refunds = payments.flatMap(p => p.refunds);
  const prior = target.kind === "late" ? refunds.find(r => r.id === target.refundId && r.idempotencyKey === `late-payment:${r.paymentId}`)
    : refunds.find(r => r.idempotencyKey === `manual-return:${target.returnId}`);
  const amount = target.kind === "return" ? parseKes(target.amount) : prior ? parseKes(prior.amount.toFixed(2)) : null;
  if (amount === null) throw new Error("REFUND_NOT_FOUND");
  if (amount <= 0n) throw new Error("REFUND_AMOUNT_MUST_BE_POSITIVE");
  if (prior && completed(prior.status)) {
    if (prior.providerReference !== reference || parseKes(prior.amount.toFixed(2)) !== amount) throw new Error("REFUND_ALREADY_RECORDED");
    return prior;
  }
  if (target.kind === "late" && (prior?.status !== "PENDING" || order.status !== "REFUND_PENDING")) throw new Error("REFUND_STATE_CONFLICT");
  if (await tx.refund.findUnique({ where: { providerReference: reference }, select: { id: true } })) throw new Error("REFUND_REFERENCE_USED");
  const sum = (rows: { amount: Prisma.Decimal }[]) => rows.reduce((total, row) => total + parseKes(row.amount.toFixed(2)), 0n);
  const totalPaid = sum(payments), totalReturned = sum(refunds.filter(r => completed(r.status)));
  const payment = payments.find(p => (!prior || p.id === prior.paymentId) &&
    amount + sum(p.refunds.filter(r => completed(r.status) || (r.status === "PENDING" && r.id !== prior?.id))) <= parseKes(p.amount.toFixed(2)));
  if (!payment || totalReturned + amount > totalPaid) throw new Error("REFUND_EXCEEDS_PAID_AMOUNT");
  if (target.kind === "late" && amount !== parseKes(payment.amount.toFixed(2))) throw new Error("REFUND_STATE_CONFLICT");
  const recorded = { status: "MANUAL_RECORDED", providerReference: reference, processedAt: new Date(), createdById: actorId };
  const refund = target.kind === "return"
    ? await tx.refund.create({ data: { ...recorded, paymentId: payment.id, amount: formatKes(amount), idempotencyKey: `manual-return:${target.returnId}`, reason: `Manual refund for return ${target.returnId}` } })
    : await tx.refund.update({ where: { id: target.refundId, status: "PENDING" }, data: recorded });
  const paymentFull = sum(payment.refunds.filter(r => completed(r.status))) + amount === parseKes(payment.amount.toFixed(2));
  await tx.payment.update({ where: { id: payment.id }, data: { status: paymentFull ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
  const full = totalReturned + amount === totalPaid;
  const paymentStatus = full ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;
  const status = full ? "REFUNDED" : target.kind === "return" ? "DELIVERED" : order.status;
  await tx.order.update({ where: { id: orderId }, data: { status, paymentStatus } });
  await tx.orderStatusHistory.create({ data: { orderId, oldStatus: order.status, newStatus: status, changedById: actorId, note: "Manual M-Pesa refund recorded" } });
  await tx.auditLog.create({ data: { actorId, action: "MANUAL_REFUND_RECORDED", entityType: "Refund", entityId: refund.id,
    afterData: { orderId, paymentId: payment.id, amount: formatKes(amount), reference, providerRefundExecuted: false } } });
  await queueCommerceMail(tx, `refund:${refund.id}`, order.userId, orderId, { title: "Refund recorded", message: `The studio recorded an M-Pesa refund of KSh ${formatKes(amount)}. Contact us with your order number if it does not match your records.` });
  return refund;
}

export async function recordLateRefund(actorId: string, orderId: string, refundId: string, reference: string) {
  return prisma.$transaction(async tx => {
    await lockOrder(tx, orderId);
    return recordManualRefund(tx, actorId, orderId, reference, { kind: "late", refundId });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
