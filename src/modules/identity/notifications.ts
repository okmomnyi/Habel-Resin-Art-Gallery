import "server-only";

import { NotificationStatus, NotificationType } from "@/generated/prisma";
import { prisma } from "@/lib/db";

type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  type: NotificationType;
  userId?: string;
};

/** Send through Brevo when configured; always persist an attempt and never treat missing config as delivery. */
export async function sendIdentityEmail(message: EmailMessage): Promise<"sent" | "unavailable" | "failed"> {
  const log = await prisma.notificationLog.create({
    data: {
      userId: message.userId,
      notificationType: message.type,
      provider: "brevo",
      status: NotificationStatus.QUEUED,
      attempts: 1,
    },
  });

  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || "Atelier";
  if (!apiKey || !senderEmail) {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.FAILED, errorMessage: "Brevo is not configured" },
    });
    return "unavailable";
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      await prisma.notificationLog.update({
        where: { id: log.id },
        data: { status: NotificationStatus.FAILED, errorMessage: `Brevo HTTP ${response.status}` },
      });
      return "failed";
    }
    const result: unknown = await response.json().catch(() => ({}));
    const messageId = typeof result === "object" && result !== null && "messageId" in result && typeof result.messageId === "string"
      ? result.messageId
      : null;
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.SENT, providerReference: messageId, sentAt: new Date() },
    });
    return "sent";
  } catch {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.FAILED, errorMessage: "Brevo request failed" },
    });
    return "failed";
  }
}

export function identityEmailTemplate(title: string, message: string, url: string): string {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeUrl = escapeHtml(url);
  return `<!doctype html><html><body style="margin:0;background:#f5f1e9;color:#252923;font-family:Arial,sans-serif"><main style="max-width:560px;margin:40px auto;padding:36px;background:#fff"><p style="color:#789a94;letter-spacing:.15em;text-transform:uppercase;font-size:11px">Atelier · Kenya</p><h1 style="font-family:Georgia,serif;font-weight:400;font-size:34px">${safeTitle}</h1><p style="line-height:1.7">${safeMessage}</p><p style="margin-top:28px"><a href="${safeUrl}" style="display:inline-block;background:#252923;color:#fff;padding:14px 20px;text-decoration:none">Continue securely</a></p><p style="font-size:12px;color:#77766f">If you did not request this, you can ignore this email.</p></main></body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
