import { jsonError, assertSameOrigin } from "@/modules/identity/http";
import { beginAdminMfaEnrollment, getCurrentAdminSession } from "@/modules/identity/service";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = requestClientKey(request);
    await rateLimitIdentity(`admin-mfa-setup:ip:${ip}`, { limit: 6, windowMs: 15 * 60_000 });
    const session = await getCurrentAdminSession();
    if (session) await rateLimitIdentity(`admin-mfa-setup:session:${session.id}`, { limit: 4, windowMs: 15 * 60_000 });
    const data = await beginAdminMfaEnrollment();
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
