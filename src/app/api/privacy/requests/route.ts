import { PrivacyRequestType } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";

const schema = z.object({
  email: z.string().trim().email().max(254),
  requestType: z.nativeEnum(PrivacyRequestType),
  description: z.string().trim().max(2000).optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`privacy-request:ip:${ip}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    const contentType = request.headers.get("content-type") || "";
    let input: unknown;
    if (contentType.includes("multipart/form-data") || contentType.includes("application/x-www-form-urlencoded")) {
      input = Object.fromEntries((await request.formData()).entries());
    } else {
      input = await request.json();
    }
    const parsed = schema.parse(input);
    const email = parsed.email.toLowerCase();
    await rateLimitIdentity(`privacy-request:email:${sha256(email)}`, { limit: 3, windowMs: 24 * 60 * 60 * 1000 });
    const account = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    const saved = await prisma.privacyRequest.create({ data: {
      userId: account?.id,
      email,
      requestType: parsed.requestType,
      description: parsed.description?.trim() || null,
    }, select: { id: true, receivedAt: true } });
    return Response.json({ data: { accepted: true, requestReference: saved.id, receivedAt: saved.receivedAt.toISOString() } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return jsonError(error); }
}
