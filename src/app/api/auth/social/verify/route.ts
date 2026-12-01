import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { verifiedSocialIdentity } from "@/modules/identity/clerk-social";
import { issueSocialTicket } from "@/modules/identity/social-account";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`social:verify:${requestClientKey(request)}`, { limit: 30, windowMs: 15 * 60_000 });
    await issueSocialTicket(await verifiedSocialIdentity(request));
    return Response.json({ data: { verified: true } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
