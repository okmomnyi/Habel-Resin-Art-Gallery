import { ConsentType, NotificationStatus, NotificationType } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { readNewsletterUnsubscribeToken } from "@/modules/communications/newsletter";

const schema = z.object({ token: z.string().min(20).max(600) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`newsletter-unsubscribe:${requestClientKey(request)}`, { limit: 10, windowMs: 60 * 60 * 1000 });
    const { token } = schema.parse(await request.json());
    const email = readNewsletterUnsubscribeToken(token);
    if (!email) return Response.json({ error: { code: "INVALID_UNSUBSCRIBE_LINK", message: "This unsubscribe link is invalid." } }, { status: 400 });
    const subscription = await prisma.newsletterSubscription.findUnique({ where: { email }, include: { consentRecord: true } });
    if (!subscription || subscription.unsubscribedAt) return Response.json({ data: { unsubscribed: true, providerSync: "already_unsubscribed" } }, { status: 200 });
    await prisma.$transaction(async (tx) => {
      const consent = await tx.consentRecord.create({ data: {
        email,
        consentType: ConsentType.MARKETING,
        granted: false,
        source: "NEWSLETTER_UNSUBSCRIBE_LINK",
        noticeVersion: "2026-11-28-v1",
        withdrawnAt: new Date(),
      } });
      await tx.newsletterSubscription.update({ where: { id: subscription.id }, data: { unsubscribedAt: new Date(), consentRecordId: consent.id } });
    });
    const apiKey = process.env.BREVO_API_KEY;
    const listId = Number(process.env.BREVO_NEWSLETTER_LIST_ID);
    if (!apiKey || !Number.isSafeInteger(listId) || listId < 1) {
      return Response.json({ data: { unsubscribed: true, providerSync: "not_configured" } }, { status: 200 });
    }
    let providerSync: "sent" | "pending" = "pending";
    try {
      const response = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
        method: "PUT",
        headers: { "api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({ unlinkListIds: [listId] }),
        signal: AbortSignal.timeout(8_000),
      });
      providerSync = response.ok || response.status === 204 ? "sent" : "pending";
      await prisma.notificationLog.create({ data: {
        notificationType: NotificationType.OTHER,
        provider: "brevo",
        status: providerSync === "sent" ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: providerSync === "sent" ? null : `Brevo unsubscribe sync failed with HTTP ${response.status}`,
        sentAt: providerSync === "sent" ? new Date() : null,
      } });
    } catch {
      await prisma.notificationLog.create({ data: { notificationType: NotificationType.OTHER, provider: "brevo", status: NotificationStatus.FAILED, errorMessage: "Brevo unsubscribe sync request failed" } });
    }
    return Response.json({ data: { unsubscribed: true, providerSync } }, { status: 200 });
  } catch (error) {
    return jsonError(error);
  }
}
