import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { verifyEmail } from "@/modules/identity/service";
import { requestClientKey, rateLimitIdentity } from "@/modules/identity/rate-limit";
import { emailVerificationUrl } from "@/modules/identity/verification-link";

const schema = z.object({ token: z.string().min(32).max(128) }).strict();

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") || "";
  try {
    await rateLimitIdentity(`verify:ip:${requestClientKey(request)}`, { limit: 20, windowMs: 15 * 60_000 });
    const validatedToken = schema.shape.token.parse(token);
    const page = new URL(emailVerificationUrl(process.env.APP_URL || new URL(request.url).origin, validatedToken));
    // A GET only opens the activation page; the token is submitted by the user's browser.
    return Response.redirect(page, 303);
  } catch {
    return Response.redirect(new URL("/auth/verify-email?status=invalid", process.env.APP_URL || new URL(request.url).origin), 303);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`verify:ip:${requestClientKey(request)}`, { limit: 20, windowMs: 15 * 60_000 });
    const { token } = schema.parse(await readJson(request));
    await verifyEmail(token);
    return Response.json({ data: { verified: true }, message: "Email verified." });
  } catch (error) {
    return jsonError(error);
  }
}
