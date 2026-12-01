import { sha256 } from "@/modules/identity/crypto";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { completeSocialAccount, completeSocialSchema } from "@/modules/identity/social-account";
import { socialConfig } from "@/modules/identity/social-config";
import { IdentityError } from "@/modules/identity/service";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!socialConfig()) throw new IdentityError("SOCIAL_UNAVAILABLE", "Use your shop password to sign in.", 503);
    await rateLimitIdentity(`social:complete:${requestClientKey(request)}`, { limit: 15, windowMs: 15 * 60_000 });
    const input = completeSocialSchema.parse(await request.json());
    if (input.action === "link") await rateLimitIdentity(`login:email:${sha256(input.email)}`, { limit: 8, windowMs: 15 * 60_000 });
    await completeSocialAccount(input);
    return Response.json({ data: { signedIn: true } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
