import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { getCurrentAdminSession, verifyAdminMfaChallenge } from "@/modules/identity/service";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

const schema = z.object({ code: z.string().trim().min(6).max(32) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`admin-mfa-challenge:ip:${ip}`, { limit: 12, windowMs: 15 * 60_000 });
    const session = await getCurrentAdminSession();
    if (session) await rateLimitIdentity(`admin-mfa-challenge:session:${session.id}`, { limit: 6, windowMs: 15 * 60_000 });
    const { code } = schema.parse(await readJson(request));
    await verifyAdminMfaChallenge(code);
    return Response.json({ data: { verified: true }, message: "Administrator sign-in verified." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
