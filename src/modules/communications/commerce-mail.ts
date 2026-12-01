import "server-only";
import { Prisma, type NotificationType } from "@/generated/prisma";
import { z } from "zod";
import { createNewsletterUnsubscribeToken } from "./newsletter";
import { contactMessage } from "./contact";
import { prisma } from "@/lib/db";
import { studioLetter } from "./letter";
import { appUrl } from "@/lib/app-url";
import { brandName } from "@/lib/brand";
import { postBrevoEmail } from "./brevo";
import { customOrderInvoice, paymentReceipt } from "./receipts";

const provider = "commerce-brevo";
const types = { receipt: "PAYMENT_CONFIRMATION", invoice: "ORDER_CONFIRMATION", quote: "QUOTATION_NOTIFICATION",
  "art-received": "CUSTOM_REQUEST_CONFIRMATION", "art-declined": "OTHER", welcome: "OTHER", "studio-order": "ADMIN_NEW_ORDER",
  "studio-art": "ADMIN_CUSTOM_REQUEST", "failed-payment": "PAYMENT_FAILURE", "return-open": "RETURN_CONFIRMATION",
  "return-update": "REFUND_UPDATE", refund: "REFUND_UPDATE", dispatch: "DISPATCH_CONFIRMATION", delivered: "DELIVERY_CONFIRMATION",
  tracking: "TRACKING_UPDATE", "contact-studio": "OTHER", "contact-ack": "OTHER" } as const satisfies Record<string, NotificationType>;
type Event = keyof typeof types;
export type MailKey = `${Event}:${string}`;

export async function queueCommerceMail(tx: Prisma.TransactionClient, key: MailKey, userId?: string, orderId?: string, payload?: Prisma.InputJsonObject) {
  const type = types[key.split(":")[0] as Event];
  await tx.notificationLog.upsert({ where: { idempotencyKey: key }, update: {}, create: {
    idempotencyKey: key, provider, userId, orderId, payload, notificationType: type, status: "QUEUED", nextAttemptAt: new Date(),
  } });
}

async function messageFor(key: string, archiveId: string, payload: Prisma.JsonValue, orderId: string | null) {
  const [event, id] = key.split(":");
  if (event === "contact-studio") return contactMessage(payload);
  if (event === "contact-ack") return { to: z.object({ email: z.string().email() }).parse(payload).email, subject: "Your studio enquiry was received",
    ...studioLetter({ title: "We received your enquiry", paragraphs: ["Thank you for contacting Habel Accessories. The studio will reply to the address supplied on the form. This is not a newsletter subscription."] }) };
  if (event === "welcome") {
    const sub = await prisma.newsletterSubscription.findUnique({ where: { consentRecordId: id } });
    if (!sub || sub.unsubscribedAt) return null;
    const url = new URL("/newsletter/unsubscribe", appUrl()); url.searchParams.set("token", createNewsletterUnsubscribeToken(sub.email));
    return { to: sub.email, subject: "Studio notes subscription", ...studioLetter({ title: "You’re subscribed to studio notes", paragraphs: ["You can change this preference in your account or unsubscribe below."], action: { label: "Unsubscribe", url: url.href } }) };
  }
  if (event === "studio-art" || event === "studio-order") {
    const to = z.string().email().parse(process.env.STUDIO_ALERT_EMAIL || process.env.CONTACT_RECIPIENT_EMAIL);
    if (event === "studio-art") {
      const request = await prisma.customRequest.findUniqueOrThrow({ where: { id }, select: { trackingNumber: true } });
      return { to, subject: `New commission · ${request.trackingNumber}`, ...studioLetter({ title: "New custom artwork request", paragraphs: [`Request ${request.trackingNumber} is ready for studio review.`],
        action: { label: "Open studio request", url: new URL(`/admin/custom-requests?tracking=${request.trackingNumber}`, appUrl()).href } }) };
    }
    const order = await prisma.order.findUniqueOrThrow({ where: { id }, select: { orderNumber: true } });
    return { to, subject: `Paid studio order · ${order.orderNumber}`, ...studioLetter({ title: "A new order was paid", paragraphs: [`Open ${order.orderNumber} for the current payment and fulfilment details.`],
      action: { label: "View studio order", url: new URL(`/admin/orders/${id}`, appUrl()).href } }) };
  }
  if (["failed-payment","return-open","return-update","refund","dispatch","delivered","tracking"].includes(event)) {
    if (!orderId) throw new Error("Missing order for service update");
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { orderNumber: true, status: true, paidAt: true, user: { select: { email: true } } } });
    const note = z.object({ title: z.string(), message: z.string(), orderStatus: z.string().optional(), returnId: z.uuid().optional(),
      shipmentId: z.uuid().optional(), status: z.string().optional() }).parse(payload);
    if ((event === "failed-payment" && order.paidAt) || (note.orderStatus && order.status !== note.orderStatus)) return null;
    if (note.returnId && (await prisma.returnRequest.findUniqueOrThrow({ where: { id: note.returnId }, select: { status: true } })).status !== note.status) return null;
    if (note.shipmentId && (await prisma.shipment.findUniqueOrThrow({ where: { id: note.shipmentId }, select: { status: true } })).status !== note.status) return null;
    const returns = event === "return-open" || event === "return-update";
    return { to: order.user.email, subject: `${note.title} · ${order.orderNumber}`, ...studioLetter({ title: note.title, paragraphs: [note.message],
      action: { label: returns ? "View returns" : "View order", url: new URL(returns ? "/account?section=orders" : `/account/orders/${order.orderNumber}`, appUrl()).href } }) };
  }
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
    const message = await messageFor(key, job.id, job.payload, job.orderId);
    if (!message) {
      await prisma.notificationLog.update({ where: attempt, data: { status: "CANCELLED", errorMessage: "Notification no longer applies.", nextAttemptAt: null } });
      return "cancelled" as const;
    }
    const apiKey = process.env.BREVO_API_KEY, email = process.env.BREVO_SENDER_EMAIL;
    if (!apiKey || !email) throw new Error("Transactional sender is not configured");
    const response = await postBrevoEmail({ apiKey, email, name: brandName }, { ...message, headers: { idempotencyKey: job.id } });
    if (!response.ok) throw new Error(`Transactional email HTTP ${response.status}`);
    const result = await response.json() as { messageId?: string };
    if (!result.messageId) throw new Error("Missing provider acknowledgement");
    await prisma.notificationLog.update({ where: attempt, data: { status: "SENT", providerReference: result.messageId, sentAt: new Date(), errorMessage: null, nextAttemptAt: null, payload: Prisma.DbNull } });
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
