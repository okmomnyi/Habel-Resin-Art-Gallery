import { ConsentType, NotificationStatus, NotificationType } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { requireVerifiedCustomer } from "@/modules/identity/service";

const schema = z.object({ subscribed: z.boolean() }).strict();

export async function GET() {
  try {
    const actor = await requireVerifiedCustomer();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { email: true } });
    const subscription = await prisma.newsletterSubscription.findUnique({ where: { email: user.email }, select: { unsubscribedAt: true } });
    return Response.json({ data: { subscribed: Boolean(subscription && !subscription.unsubscribedAt) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireVerifiedCustomer();
    await rateLimitIdentity(`marketing-preferences:${actor.userId}:${requestClientKey(request)}`, { limit: 10, windowMs: 60 * 60_000 });
    const { subscribed } = schema.parse(await readJson(request));
    const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { email: true } });
    const email = user.email.toLowerCase();
    const existing = await prisma.newsletterSubscription.findUnique({ where: { email } });
    if (Boolean(existing && !existing.unsubscribedAt) === subscribed) return Response.json({ data: { subscribed, providerSync: "unchanged" } });

    await prisma.$transaction(async (tx) => {
      const now = new Date();
      const consent = await tx.consentRecord.create({ data: {
        userId: actor.userId, email, consentType: ConsentType.MARKETING, granted: subscribed,
        source: "ACCOUNT_MARKETING_PREFERENCES", noticeVersion: "2026-11-28-v1",
        grantedAt: subscribed ? now : null, withdrawnAt: subscribed ? null : now,
      } });
      await tx.newsletterSubscription.upsert({
        where: { email },
        create: { email, consentRecordId: consent.id, ...(subscribed ? {} : { unsubscribedAt: now }) },
        update: { consentRecordId: consent.id, subscribedAt: subscribed ? now : undefined, unsubscribedAt: subscribed ? null : now, providerContactId: subscribed ? undefined : null },
      });
    });

    const apiKey = process.env.BREVO_API_KEY;
    const listId = Number(process.env.BREVO_NEWSLETTER_LIST_ID);
    if (!apiKey || !Number.isSafeInteger(listId) || listId < 1) return Response.json({ data: { subscribed, providerSync: "not_configured" } }, { status: 202 });
    try {
      const response = await fetch(subscribed ? "https://api.brevo.com/v3/contacts" : `https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
        method: subscribed ? "POST" : "PUT",
        headers: { "api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify(subscribed ? { email, listIds: [listId], updateEnabled: true } : { unlinkListIds: [listId] }),
        signal: AbortSignal.timeout(8_000),
      });
      const sent = response.ok || response.status === 204;
      await prisma.notificationLog.create({ data: { notificationType: NotificationType.OTHER, provider: "brevo", status: sent ? NotificationStatus.SENT : NotificationStatus.FAILED, errorMessage: sent ? null : `Marketing preference sync failed with HTTP ${response.status}`, sentAt: sent ? new Date() : null } });
      return Response.json({ data: { subscribed, providerSync: sent ? "sent" : "pending" } }, { status: sent ? 200 : 202 });
    } catch {
      await prisma.notificationLog.create({ data: { notificationType: NotificationType.OTHER, provider: "brevo", status: NotificationStatus.FAILED, errorMessage: "Marketing preference sync request failed" } });
      return Response.json({ data: { subscribed, providerSync: "pending" } }, { status: 202 });
    }
  } catch (error) { return jsonError(error); }
}
