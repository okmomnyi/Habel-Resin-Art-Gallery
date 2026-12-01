import "server-only";
import { z } from "zod";
import { studioLetter } from "./letter.ts";

export const enquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  message: z.string().trim().min(10).max(3000),
});

export class ContactDeliveryError extends Error {
  readonly status: 502 | 503;
  constructor(status: 502 | 503) {
    super("Your message could not be sent. Please try again later.");
    this.status = status;
  }
}

export function contactMessage(input: unknown) {
  const { name, email, message } = enquirySchema.parse(input);
  const recipient = z.string().email().safeParse(process.env.CONTACT_RECIPIENT_EMAIL);
  if (!recipient.success) {
    console.error("Contact email delivery is not configured");
    throw new ContactDeliveryError(503);
  }
  return { to: recipient.data, replyTo: email, subject: "New enquiry from the gallery contact form",
    ...studioLetter({ title: "New studio enquiry", paragraphs: [`From: ${name}\nEmail: ${email}`, message], note: "Reply to this message to contact the visitor directly." }) };
}
