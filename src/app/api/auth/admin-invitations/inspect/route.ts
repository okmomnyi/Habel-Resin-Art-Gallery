import { inspectInviteSchema } from "@/modules/identity/admin-invitation-policy";
import { inspectAdminInvitation } from "@/modules/identity/admin-invitations";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`admin-invites:inspect:${requestClientKey(request)}`, { limit: 30, windowMs: 15 * 60_000 });
    const { token } = inspectInviteSchema.parse(await readJson(request));
    return Response.json({ data: await inspectAdminInvitation(token) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
