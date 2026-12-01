import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { enquirySchema } from "@/modules/communications/contact";
import { queueCommerceMail } from "@/modules/communications/commerce-mail";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`contact:ip:${requestClientKey(request)}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    const enquiry = enquirySchema.parse(await request.json());
    const email = enquiry.email.toLowerCase();
    const hash = (s: string) => createHash("sha256").update(s).digest("hex");
    await rateLimitIdentity(`contact:email:${hash(email)}`, { limit: 5, windowMs: 3_600_000 });
    const requestId = z.string().uuid().parse(request.headers.get("idempotency-key") ?? randomUUID());
    const key = hash(JSON.stringify([requestId, email, enquiry.name, enquiry.message]));
    await prisma.$transaction(async tx => {
      await queueCommerceMail(tx, `contact-studio:${key}`, undefined, undefined, { ...enquiry, email });
      await queueCommerceMail(tx, `contact-ack:${key}`, undefined, undefined, { email });
    });
    return Response.json({ data: { accepted: true } }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
