import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { loginUser, normalizeEmail } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";

const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`login:ip:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
    const input = schema.parse(await readJson(request));
    const email = normalizeEmail(input.email);
    await rateLimitIdentity(`login:email:${sha256(email)}`, { limit: 8, windowMs: 15 * 60_000 });
    const result = await loginUser(email, input.password);
    return Response.json({ data: result, message: result.requiresSecondFactor
      ? "Administrator password accepted. Complete second-factor verification to continue."
      : "Signed in." });
  } catch (error) {
    return jsonError(error);
  }
}
