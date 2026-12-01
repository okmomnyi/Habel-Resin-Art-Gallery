import "server-only";

export function socialConfig() {
  if ((process.env.CLERK_SOCIAL_SIGN_IN_ENABLED ?? "true") !== "true") return null;
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY, secretKey = process.env.CLERK_SECRET_KEY;
  return publishableKey && secretKey ? { publishableKey, secretKey } : null;
}
