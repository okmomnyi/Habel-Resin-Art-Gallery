import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { normalizeEmail, registerUser } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { sha256 } from "@/modules/identity/crypto";
import { registrationSchema } from "@/modules/identity/registration-schema";
import { registrationResultMessage } from "@/modules/identity/registration-outcome";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`register:ip:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
    const input = registrationSchema.parse(await readJson(request));
    const email = normalizeEmail(input.email);
    await rateLimitIdentity(`register:email:${sha256(email)}`, { limit: 4, windowMs: 60 * 60_000 });
    const result = await registerUser({ name: input.name, email, password: input.password });
    return Response.json({ data: result, message: registrationResultMessage(result) }, { status: result.status === "created" ? 201 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
