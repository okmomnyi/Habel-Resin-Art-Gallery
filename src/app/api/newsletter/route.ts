import { ConsentType, NotificationStatus, NotificationType } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { createNewsletterUnsubscribeToken } from "@/modules/communications/newsletter";

const inputSchema = z.object({
  email: z.string().trim().email().max(254),
  consent: z.union([z.literal(true), z.literal("on"), z.literal("true")]),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`newsletter:${requestClientKey(request)}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    const contentType = request.headers.get("content-type") || "";
    let raw: unknown;
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      raw = { email: form.get("email"), consent: form.get("consent") };
    } else {
      raw = await request.json();
    }
    const parsed = inputSchema.parse(raw);
    const email = parsed.email.toLowerCase();

    const existing = await prisma.newsletterSubscription.findUnique({ where: { email } });
    if (existing && !existing.unsubscribedAt) {
      return Response.json({ data: { accepted: true, providerSync: "already_subscribed" } }, { status: 200 });
    }

    const subscription = await prisma.$transaction(async (tx) => {
      const consent = await tx.consentRecord.create({ data: {
        email,
        consentType: ConsentType.MARKETING,
        granted: true,
        source: "STOREFRONT_NEWSLETTER",
        noticeVersion: "2026-11-28-v1",
        grantedAt: new Date(),
      } });
      return tx.newsletterSubscription.upsert({
        where: { email },
        create: { email, consentRecordId: consent.id },
        update: { consentRecordId: consent.id, subscribedAt: new Date(), unsubscribedAt: null, providerContactId: null },
      });
    });

    const apiKey = process.env.BREVO_API_KEY;
    const listId = Number(process.env.BREVO_NEWSLETTER_LIST_ID);
    const senderReady = Boolean(apiKey && Number.isSafeInteger(listId) && listId > 0);
    if (!senderReady) {
      return Response.json({ data: { accepted: true, providerSync: "not_configured" } }, { status: 202 });
    }

    try {
      const response = await fetch("https://api.brevo.com/v3/contacts", {
        method: "POST",
        headers: { "api-key": apiKey!, "content-type": "application/json" },
        body: JSON.stringify({ email, listIds: [listId], updateEnabled: true }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok && response.status !== 204) {
        await prisma.notificationLog.create({ data: {
          notificationType: NotificationType.OTHER,
          provider: "brevo",
          status: NotificationStatus.FAILED,
          errorMessage: `Newsletter contact sync failed with HTTP ${response.status}`,
        } });
        return Response.json({ data: { accepted: true, providerSync: "pending" } }, { status: 202 });
      }
      const payload: unknown = response.status === 204 ? {} : await response.json().catch(() => ({}));
      const providerContactId = typeof payload === "object" && payload !== null && "id" in payload && (typeof payload.id === "string" || typeof payload.id === "number")
        ? String(payload.id)
        : null;
      if (providerContactId) await prisma.newsletterSubscription.update({ where: { id: subscription.id }, data: { providerContactId } });
      await prisma.notificationLog.create({ data: {
        notificationType: NotificationType.OTHER,
        provider: "brevo",
        providerReference: providerContactId,
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      } });
      const unsubscribeToken = createNewsletterUnsubscribeToken(email);
      const unsubscribeUrl = new URL("/newsletter/unsubscribe", process.env.APP_URL || "http://localhost:3000");
      unsubscribeUrl.searchParams.set("token", unsubscribeToken);
      const welcome = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": apiKey!, "content-type": "application/json" },
        body: JSON.stringify({
          sender: { email: process.env.BREVO_SENDER_EMAIL, name: process.env.BREVO_SENDER_NAME || "Habel Resin Art Gallery" },
          to: [{ email }],
          subject: "Studio notes subscription",
          htmlContent: `<html><body style="background:#f5f1e9;color:#252923;font-family:Arial,sans-serif"><main style="max-width:560px;margin:40px auto;padding:36px;background:#fff"><p style="color:#789a94;letter-spacing:.15em;text-transform:uppercase;font-size:11px">Habel Resin Art Gallery · Kenya</p><h1 style="font-family:Georgia,serif;font-weight:400">You’re subscribed.</h1><p style="line-height:1.7">Thanks for asking to receive occasional studio notes. You can unsubscribe at any time.</p><p><a href="${unsubscribeUrl.toString()}" style="color:#252923">Unsubscribe from studio notes</a></p></main></body></html>`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      await prisma.notificationLog.create({ data: {
        notificationType: NotificationType.OTHER,
        provider: "brevo",
        status: welcome.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: welcome.ok ? null : `Newsletter welcome email failed with HTTP ${welcome.status}`,
        sentAt: welcome.ok ? new Date() : null,
      } });
      return Response.json({ data: { accepted: true, providerSync: "sent" } }, { status: 201 });
    } catch {
      await prisma.notificationLog.create({ data: {
        notificationType: NotificationType.OTHER,
        provider: "brevo",
        status: NotificationStatus.FAILED,
        errorMessage: "Newsletter contact sync request failed",
      } });
      return Response.json({ data: { accepted: true, providerSync: "pending" } }, { status: 202 });
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ data: { accepted: true, providerSync: "already_subscribed" } }, { status: 200 });
    }
    return jsonError(error);
  }
}
