import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { normalizeEmail, requestPasswordReset } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";

const schema = z.object({ email: z.string().trim().email().max(254) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`reset:ip:${ip}`, { limit: 6, windowMs: 60 * 60_000 });
    const { email: rawEmail } = schema.parse(await readJson(request));
    const email = normalizeEmail(rawEmail);
    await rateLimitIdentity(`reset:email:${sha256(email)}`, { limit: 4, windowMs: 60 * 60_000 });
    const result = await requestPasswordReset(email);
    return Response.json({ data: { accepted: result.accepted }, message: "If an account exists for this address, we’ll send a reset link." }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
