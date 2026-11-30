import "server-only";
import { z } from "zod";
import { postBrevoEmail } from "./brevo.ts";
import { studioLetter } from "./letter.ts";
import { brandName } from "../../lib/brand.ts";

const enquiry = z.object({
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

export async function sendContactEnquiry(input: unknown) {
  const { name, email, message } = enquiry.parse(input);
  const config = z.object({
    CONTACT_RECIPIENT_EMAIL: z.string().email(),
    BREVO_SENDER_EMAIL: z.string().email(),
    BREVO_API_KEY: z.string().min(1),
  }).safeParse(process.env);
  if (!config.success) {
    console.error("Contact email delivery is not configured");
    throw new ContactDeliveryError(503);
  }
  const { CONTACT_RECIPIENT_EMAIL: to, BREVO_SENDER_EMAIL: sender, BREVO_API_KEY: apiKey } = config.data;
  let response: Response;
  try {
    response = await postBrevoEmail({ apiKey, email: sender, name: brandName }, {
      to, replyTo: email, subject: "New enquiry from the gallery contact form",
      ...studioLetter({ title: "New studio enquiry", paragraphs: [`From: ${name}\nEmail: ${email}`, message], note: "Reply to this message to contact the visitor directly." }),
    });
  } catch (error) {
    console.error("Contact email provider request failed", error instanceof Error ? error.name : "unknown error");
    throw new ContactDeliveryError(502);
  }
  if (response.status !== 201) {
    console.error("Contact email provider rejected the message", response.status);
    throw new ContactDeliveryError(502);
  }
}
