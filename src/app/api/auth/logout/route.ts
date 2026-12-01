import { jsonError, assertSameOrigin } from "@/modules/identity/http";
import { destroySession } from "@/modules/identity/service";
import { discardSocialTicket } from "@/modules/identity/social-account";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await destroySession();
    await discardSocialTicket();
    return Response.json({ data: { signedOut: true } });
  } catch (error) {
    return jsonError(error);
  }
}
