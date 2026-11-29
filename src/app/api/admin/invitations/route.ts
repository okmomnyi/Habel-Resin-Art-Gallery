import { requireInvitationOwner, revokeAdminInvitation, sendAdminInvitation } from "@/modules/identity/admin-invitations";
import { revokeInviteSchema, sendInviteSchema } from "@/modules/identity/admin-invitation-policy";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { rateLimitIdentity } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const owner = await requireInvitationOwner();
    await rateLimitIdentity(`admin-invites:send:${owner.userId}`, { limit: 12, windowMs: 60 * 60_000 });
    const { email } = sendInviteSchema.parse(await readJson(request));
    await sendAdminInvitation(owner.userId, email);
    return Response.json({ message: "Invitation emailed. The link is valid for 24 hours." }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const owner = await requireInvitationOwner();
    const { id } = revokeInviteSchema.parse(await readJson(request));
    await revokeAdminInvitation(owner.userId, id);
    return Response.json({ message: "Invitation revoked." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
