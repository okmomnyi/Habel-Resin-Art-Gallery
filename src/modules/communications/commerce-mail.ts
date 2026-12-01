import "server-only";
import type { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { studioLetter } from "./letter";
import { appUrl } from "@/lib/app-url";
import { brandName } from "@/lib/brand";
import { postBrevoEmail } from "./brevo";
import { customOrderInvoice, paymentReceipt } from "./receipts";

const provider = "commerce-brevo";
type Event = "receipt" | "invoice" | "quote" | "art-received" | "art-declined";
export type MailKey = `${Event}:${string}`;

export async function queueCommerceMail(tx: Prisma.TransactionClient, key: MailKey, userId: string, orderId?: string) {
  const type = key.startsWith("receipt:") ? "PAYMENT_CONFIRMATION" : key.startsWith("invoice:") ? "ORDER_CONFIRMATION" : key.startsWith("quote:") ? "QUOTATION_NOTIFICATION" : key.startsWith("art-received:") ? "CUSTOM_REQUEST_CONFIRMATION" : "OTHER";
  await tx.notificationLog.upsert({ where: { idempotencyKey: key }, update: {}, create: {
    idempotencyKey: key, provider, userId, orderId, notificationType: type, status: "QUEUED", nextAttemptAt: new Date(),
  } });
}

async function messageFor(key: string, archiveId: string) {
  const [event, id] = key.split(":");
  if (event === "quote") {
    const quote = await prisma.quotation.findUniqueOrThrow({ where: { id }, include: { customRequest: { select: { trackingNumber: true, status: true, user: { select: { name: true, email: true } } } } } });
    if (quote.status !== "SENT" || quote.expiresAt <= new Date() || quote.customRequest.status !== "QUOTED") return null;
    const { user, trackingNumber } = quote.customRequest;
    const url = new URL(`/account?section=commissions&tracking=${encodeURIComponent(trackingNumber)}`, appUrl()).href;
    return { to: user.email, subject: `Artwork quotation · ${trackingNumber}`, ...studioLetter({ title: "Your artwork quotation is ready",
      paragraphs: [`Hello ${user.name},`, `Artwork: KSh ${quote.amount.toFixed(2)}. Delivery: KSh ${quote.deliveryAmount.toFixed(2)}.`, `Review the current offer and terms for ${trackingNumber} in your account. A revised quotation replaces any previous unaccepted offer. You will receive an invoice only if you accept.`],
      action: { label: "Review quotation", url } }) };
  }
  if (event === "receipt") {
    const receipt = await paymentReceipt(id, archiveId);
    const url = new URL(`/account/orders/${encodeURIComponent(receipt.orderNumber)}`, appUrl()).href;
    const paragraphs = [`Hello ${receipt.recipient.name},`, `We received your payment for ${receipt.orderNumber}. Your receipt is attached.`];
    if (receipt.late) paragraphs.push("Your payment arrived after checkout closed. The studio will review the refund; this order will not be dispatched.");
    return { to: receipt.recipient.email, subject: `Payment receipt · ${receipt.orderNumber}`, ...studioLetter({ title: "Your payment receipt", paragraphs, action: { label: "View order", url }, note: "If you do not recognise this payment, contact the studio with your order number." }), attachment: [{ name: receipt.filename, content: receipt.bytes.toString("base64") }] };
  }
  if (event === "invoice") {
    const invoice = await customOrderInvoice(id);
    if (!invoice) throw new Error("Invoice requires an accepted custom artwork order");
    const url = new URL(`/account/orders/${encodeURIComponent(invoice.orderNumber)}`, appUrl()).href;
    return { to: invoice.recipient.email, subject: `Custom artwork invoice · ${invoice.orderNumber}`, ...studioLetter({
      title: "Your custom artwork invoice", paragraphs: [`Hello ${invoice.recipient.name},`, `You accepted the quotation for order ${invoice.orderNumber}. The confirmed total is ${invoice.total}. Your itemised invoice is attached.`, "This invoice records your agreement. A separate receipt confirms payment."], action: { label: "View your order", url },
    }), attachment: [{ name: invoice.filename, content: invoice.bytes.toString("base64") }] };
  }
  if (event !== "art-received" && event !== "art-declined") throw new Error("Unknown commerce email");
  const request = await prisma.customRequest.findUniqueOrThrow({ where: { id }, include: { user: { select: { name: true, email: true } } } });
  const { name, email } = request.user;
  const ref = request.trackingNumber;
  const url = new URL(`/account?section=commissions&tracking=${encodeURIComponent(ref)}`, appUrl()).href;
  if (event === "art-declined" && !request.rejectionReason) throw new Error("Missing customer-facing rejection reason");
  const title = event === "art-received" ? "We received your custom artwork request" : "An update on your custom artwork request";
  const paragraphs = event === "art-received"
    ? [`Hello ${name},`, `Thank you for sending your ${request.artworkType} request. Your tracking number is ${ref}.`, "The studio will review the details. You can follow its status and any quotations in your account."]
    : [`Hello ${name},`, `Thank you for sharing your design with us. We’re sorry we can’t take on request ${ref}.`, `The studio’s reason: ${request.rejectionReason}`, `If you’d like to discuss a different approach, contact the studio and quote ${ref}.`];
  return { to: email, subject: `${title} · ${ref}`, ...studioLetter({ title, paragraphs, action: { label: "Track your request", url } }) };
}

async function deliver(key: string) {
  const job = await prisma.notificationLog.findUniqueOrThrow({ where: { idempotencyKey: key, provider } });
  if (job.status === "SENT") return "sent" as const;
  if (job.status === "CANCELLED") return "cancelled" as const;
  const now = new Date();
  const claim = await prisma.notificationLog.updateMany({ where: {
    id: job.id, status: { in: ["QUEUED", "FAILED"] }, attempts: job.attempts, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
  }, data: { status: "QUEUED", attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + 120_000) } });
  if (!claim.count) return "queued" as const;
  const attempt = { id: job.id, attempts: job.attempts + 1 };
  try {
    // Archive a verified payment even when email credentials are temporarily unavailable.
    const message = await messageFor(key, job.id);
    if (!message) {
      await prisma.notificationLog.update({ where: attempt, data: { status: "CANCELLED", errorMessage: "Quotation is no longer open.", nextAttemptAt: null } });
      return "cancelled" as const;
    }
    const apiKey = process.env.BREVO_API_KEY, email = process.env.BREVO_SENDER_EMAIL;
    if (!apiKey || !email) throw new Error("Transactional sender is not configured");
    const response = await postBrevoEmail({ apiKey, email, name: brandName }, { ...message, headers: { idempotencyKey: job.id } });
    if (!response.ok) throw new Error(`Transactional email HTTP ${response.status}`);
    const result = await response.json() as { messageId?: string };
    if (!result.messageId) throw new Error("Missing provider acknowledgement");
    await prisma.notificationLog.update({ where: attempt, data: { status: "SENT", providerReference: result.messageId, sentAt: new Date(), errorMessage: null, nextAttemptAt: null } });
    return "sent" as const;
  } catch (error) {
    const delay = Math.min(60, 2 ** Math.min(job.attempts, 6)) * 60_000;
    console.error("Commerce delivery queued for retry", job.id, error instanceof Error ? error.name : "unknown error");
    await prisma.notificationLog.update({ where: attempt, data: { status: "FAILED", errorMessage: "Receipt archival or email delivery failed; retry scheduled.", nextAttemptAt: new Date(Date.now() + delay) } });
    return "queued" as const;
  }
}

export async function attemptCommerceMail(key: MailKey) {
  try { return await deliver(key); }
  catch (error) {
    // The business transaction already committed its outbox row. A mail failure must not undo the request or payment.
    console.error("Commerce delivery remains pending", key, error instanceof Error ? error.name : "unknown error");
    return "queued" as const;
  }
}

export async function retryCommerceMail() {
  const jobs = await prisma.notificationLog.findMany({ where: { provider, status: { in: ["QUEUED", "FAILED"] }, nextAttemptAt: { lte: new Date() } }, orderBy: { nextAttemptAt: "asc" }, take: 8, select: { idempotencyKey: true } });
  const results = await Promise.all(jobs.map(job => {
    if (!job.idempotencyKey) throw new Error("Missing commerce mail key");
    return deliver(job.idempotencyKey);
  }));
  return { checked: results.length, sent: results.filter(r => r === "sent").length };
}
