import "server-only";
import { createClerkClient } from "@clerk/backend";
import { isClerkAPIResponseError } from "@clerk/backend/errors";
import { z } from "zod";
import { appUrl } from "@/lib/app-url";
import { IdentityError, normalizeEmail } from "./service";
import { socialConfig } from "./social-config";

const invalid = () => new IdentityError("SOCIAL_VERIFICATION_REQUIRED", "Complete Google or Apple sign-in again.", 401);

export async function verifiedSocialIdentity(request: Request) {
  const config = socialConfig();
  if (!config) throw new IdentityError("SOCIAL_UNAVAILABLE", "Social sign-in is unavailable. You can still use your shop password.", 503);
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) throw invalid();
  const clerk = createClerkClient({ ...config, telemetry: { disabled: true } });
  const origin = appUrl();
  // Only authenticate the explicitly supplied session token, never incidental Clerk cookies.
  const bearer = new Request(new URL("/api/auth/social/verify", origin), { headers: { authorization } });
  const state = await clerk.authenticateRequest(bearer, { authorizedParties: [origin], acceptsToken: "session_token" });
  const auth = state.toAuth();
  if (!auth?.isAuthenticated || auth.actor || auth.sessionClaims.azp !== origin) throw invalid();
  const [user, session] = await Promise.all([clerk.users.getUser(auth.userId), clerk.sessions.getSession(auth.sessionId)]).catch((error: unknown) => {
    if (!isClerkAPIResponseError(error)) throw error;
    if (error.status === 404) throw invalid();
    console.error("Could not verify Clerk customer profile and session", error.status);
    throw new IdentityError("SOCIAL_UNAVAILABLE", "The sign-in provider is unavailable. Try again or use your shop password.", 503);
  });
  const expiresAt = new Date(Math.min(session.expireAt, session.createdAt + 10 * 60_000));
  if (user.id !== auth.userId || session.id !== auth.sessionId || session.userId !== user.id || session.status !== "active" ||
      session.actor || user.banned || user.locked || user.deprovisioned || !Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) throw invalid();
  const primary = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
  const email = normalizeEmail(primary?.emailAddress ?? "");
  const external = user.externalAccounts.find(e => ["google", "apple", "oauth_google", "oauth_apple"].includes(e.provider) &&
    e.verification?.status === "verified" && normalizeEmail(e.emailAddress) === email);
  if (primary?.verification?.status !== "verified" || !z.email().max(254).safeParse(email).success || !external) {
    throw new IdentityError("SOCIAL_EMAIL_REQUIRED", "Sign in with a Google or Apple account that provides a verified email address.", 403);
  }
  return { issuer: auth.sessionClaims.iss, subject: user.id, sessionId: session.id, email, expiresAt,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ").trim().slice(0, 100) || email.split("@")[0] };
}
