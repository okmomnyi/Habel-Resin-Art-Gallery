import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { normalizeEmail, requestEmailVerification } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";

const schema = z.object({ email: z.string().trim().email().max(254) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`verify-request:ip:${ip}`, { limit: 6, windowMs: 60 * 60_000 });
    const { email: input } = schema.parse(await readJson(request));
    const email = normalizeEmail(input);
    await rateLimitIdentity(`verify-request:email:${sha256(email)}`, { limit: 3, windowMs: 60 * 60_000 });
    const result = await requestEmailVerification(email);
    return Response.json({ data: { accepted: result.accepted }, message: "If an account needs verification, we’ll send a link." }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
