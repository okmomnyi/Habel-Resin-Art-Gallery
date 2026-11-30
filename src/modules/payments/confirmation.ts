import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { attemptCommerceMail } from "@/modules/communications/commerce-mail";
import type { StkCallback } from "./contracts";
import { DarajaQueryConflict, getPaymentProvider } from "./providers";
import { applyVerifiedPaymentEvent, lockOrder } from "./service";

/** Persist only structured evidence, never the callback URL, raw payload or payer's phone. */
export async function recordMpesaCallback(callback: StkCallback, token?: string) {
  if (token !== undefined && !/^[a-f0-9]{64}$/.test(token)) return null;
  const lookup = token ? { callbackTokenHash: createHash("sha256").update(token).digest("hex") } : { providerReference: callback.checkoutRequestId };
  return prisma.$transaction(async tx => {
    const known = await tx.payment.findUnique({ where: lookup, select: { id: true, orderId: true, callbackTokenHash: true, provider: true } });
    // The unsuffixed URL is only for in-flight attempts created before per-attempt callbacks.
    if (!known || known.provider !== "MPESA" || (!token && known.callbackTokenHash)) return null;
    await lockOrder(tx, known.orderId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: known.id }, include: { order: { select: { totalAmount: true } } } });
    const duplicate = payment.callbackReceivedAt !== null;
    const changed = duplicate && (payment.callbackReference !== callback.checkoutRequestId || payment.callbackResultCode !== callback.resultCode ||
      (payment.callbackAmount?.toFixed(2) ?? null) !== callback.amount || payment.mpesaReceiptNumber !== callback.receiptNumber);
    const issue = changed ? "CONFLICTING_CALLBACKS"
      : payment.providerReference && payment.providerReference !== callback.checkoutRequestId ? "CHECKOUT_REFERENCE_MISMATCH"
      : callback.resultCode === 0 && callback.amount === null ? "CALLBACK_AMOUNT_MISSING"
      : callback.resultCode === 0 && callback.amount !== null && (!payment.amount.equals(callback.amount) || !payment.amount.equals(payment.order.totalAmount)) ? "PAYMENT_AMOUNT_MISMATCH"
      : null;
    const evidence = { callbackReference: callback.checkoutRequestId, callbackResultCode: callback.resultCode, callbackAmount: callback.amount, mpesaReceiptNumber: callback.receiptNumber };
    const newIssue = issue && (!payment.reconciliationIssue || (changed && payment.reconciliationIssue !== "CONFLICTING_CALLBACKS"));
    if (newIssue) {
      await tx.auditLog.create({ data: { action: "MPESA_RECONCILIATION_REQUIRED", entityType: "Payment", entityId: payment.id, afterData: { issue, ...evidence } } });
    }
    if (!duplicate || newIssue) {
      await tx.payment.update({ where: { id: payment.id }, data: {
        ...(!duplicate ? { ...evidence, callbackReceivedAt: new Date() } : {}),
        reconciliationIssue: changed ? "CONFLICTING_CALLBACKS" : payment.reconciliationIssue ?? issue,
        nextVerificationAt: issue || payment.reconciliationIssue || payment.providerEventReference ? null : new Date(),
      } });
    }
    return { paymentId: payment.id, duplicate, verify: !payment.reconciliationIssue && !issue && !payment.providerEventReference };
  });
}

export async function verifyRecordedPayment(id: string) {
  const now = new Date();
  const claim = await prisma.payment.updateMany({ where: { id, reconciliationIssue: null, providerEventReference: null, nextVerificationAt: { lte: now } },
    data: { nextVerificationAt: new Date(now.getTime() + 60_000), verificationAttempts: { increment: 1 } } });
  if (!claim.count) return;
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id } });
  const provider = getPaymentProvider("mpesa");
  try {
    // A very fast callback may arrive before the synchronous STK acknowledgement is committed.
    if (!payment.providerReference) throw new Error("AWAITING_STK_REFERENCE");
    if (!payment.callbackReference || payment.callbackReference !== payment.providerReference || payment.callbackResultCode === null) throw new Error("CHECKOUT_REFERENCE_MISMATCH");
    const event = await provider.verifyCallback({ checkoutRequestId: payment.providerReference, resultCode: payment.callbackResultCode, amount: payment.callbackAmount?.toFixed(2) ?? null, receiptNumber: payment.mpesaReceiptNumber });
    const result = await applyVerifiedPaymentEvent(prisma, provider, event);
    if (result.status === "SUCCEEDED" && !result.duplicate) await attemptCommerceMail(`receipt:${result.paymentId}`);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const conflict = ["CHECKOUT_REFERENCE_MISMATCH", "MPESA_CALLBACK_QUERY_MISMATCH", "PAYMENT_EVIDENCE_CONFLICT", "PAYMENT_AMOUNT_MISMATCH", "PAYMENT_ALREADY_FINAL", "ORDER_STATE_CONFLICT"].includes(code);
    const issue = conflict ? code : payment.verificationAttempts >= 8 ? "VERIFICATION_RETRIES_EXHAUSTED" : null;
    await prisma.$transaction(async tx => {
      const updated = await tx.payment.updateMany({ where: { id, verificationAttempts: payment.verificationAttempts, providerEventReference: null, reconciliationIssue: null },
        data: { reconciliationIssue: issue, nextVerificationAt: issue ? null : new Date(Date.now() + Math.min(1800, 30 * 2 ** (payment.verificationAttempts - 1)) * 1000) } });
      if (updated.count && issue) await tx.auditLog.create({ data: { action: "MPESA_RECONCILIATION_REQUIRED", entityType: "Payment", entityId: id,
        afterData: { issue, ...(error instanceof DarajaQueryConflict ? { queriedReference: error.queriedReference, queriedCode: error.queriedCode } : {}) } } });
    });
    console.warn("M-Pesa verification", id, issue ?? "retry scheduled");
  }
}

export async function retryMpesaConfirmations() {
  const due = await prisma.payment.findMany({ where: { provider: "MPESA", nextVerificationAt: { lte: new Date() }, reconciliationIssue: null, providerEventReference: null },
    select: { id: true }, orderBy: { nextVerificationAt: "asc" }, take: 8 });
  await Promise.all(due.map(({ id }) => verifyRecordedPayment(id)));
  return { checked: due.length };
}
