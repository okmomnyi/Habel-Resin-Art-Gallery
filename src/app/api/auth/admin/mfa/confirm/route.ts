import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { confirmAdminMfaEnrollment, getCurrentAdminSession } from "@/modules/identity/service";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`admin-mfa-confirm:ip:${ip}`, { limit: 8, windowMs: 15 * 60_000 });
    const session = await getCurrentAdminSession();
    if (session) await rateLimitIdentity(`admin-mfa-confirm:session:${session.id}`, { limit: 6, windowMs: 15 * 60_000 });
    const { code } = schema.parse(await readJson(request));
    const recoveryCodes = await confirmAdminMfaEnrollment(code);
    return Response.json({ data: { enrolled: true, recoveryCodes }, message: "Save these recovery codes securely. They are shown only once." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
