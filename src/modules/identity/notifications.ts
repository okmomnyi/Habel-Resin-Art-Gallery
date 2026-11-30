import "server-only";

import { NotificationStatus, NotificationType } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { postBrevoEmail } from "@/modules/communications/brevo";
import { brandName } from "@/lib/brand";
import { studioLetter } from "@/modules/communications/letter";

type EmailMessage = {
  to: string;
  subject: string;
  htmlContent: string;
  textContent: string;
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
  if (!apiKey || !senderEmail) {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.FAILED, errorMessage: "Brevo is not configured" },
    });
    return "unavailable";
  }

  try {
    const response = await postBrevoEmail({ apiKey, email: senderEmail, name: brandName }, {
      to: message.to, subject: message.subject, htmlContent: message.htmlContent, textContent: message.textContent,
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

export function identityEmailTemplate(title: string, message: string, url: string, buttonLabel = "Continue securely") {
  return studioLetter({ title, paragraphs: [message], action: { label: buttonLabel, url }, note: "If you did not request this, you can ignore this email." });
}
