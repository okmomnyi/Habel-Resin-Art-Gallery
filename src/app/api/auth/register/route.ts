import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { normalizeEmail, registerUser } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
}).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`register:ip:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
    const input = schema.parse(await readJson(request));
    const email = normalizeEmail(input.email);
    await rateLimitIdentity(`register:email:${sha256(email)}`, { limit: 4, windowMs: 60 * 60_000 });
    const result = await registerUser({ ...input, email });
    return Response.json({ data: result, message: "If this address can be registered, we’ll send an email with next steps." }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
