import { acceptInviteSchema } from "@/modules/identity/admin-invitation-policy";
import { acceptAdminInvitation } from "@/modules/identity/admin-invitations";
import { sha256 } from "@/modules/identity/crypto";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`admin-invites:accept:ip:${requestClientKey(request)}`, { limit: 12, windowMs: 15 * 60_000 });
    const input = acceptInviteSchema.parse(await readJson(request));
    await rateLimitIdentity(`admin-invites:accept:token:${sha256(input.token)}`, { limit: 6, windowMs: 15 * 60_000 });
    await acceptAdminInvitation(input);
    return Response.json({ data: { requiresSecondFactor: true } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
