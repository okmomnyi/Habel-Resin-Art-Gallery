import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { resetPassword } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";

const schema = z.object({ token: z.string().min(32).max(128), password: z.string().min(12).max(128) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`reset-complete:ip:${requestClientKey(request)}`, { limit: 10, windowMs: 60 * 60_000 });
    const input = schema.parse(await readJson(request));
    await resetPassword(input.token, input.password);
    return Response.json({ data: { reset: true }, message: "Password changed. Please sign in again." });
  } catch (error) {
    return jsonError(error);
  }
}
