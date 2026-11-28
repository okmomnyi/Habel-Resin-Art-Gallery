import { createHmac, timingSafeEqual } from "node:crypto";

function signingKey(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("A strong AUTH_SECRET is required for newsletter unsubscribe links");
  return value;
}

export function createNewsletterUnsubscribeToken(email: string): string {
  const payload = Buffer.from(email.trim().toLowerCase(), "utf8").toString("base64url");
  const signature = createHmac("sha256", signingKey()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readNewsletterUnsubscribeToken(token: string): string | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || payload.length > 400 || signature.length > 100) return null;
  try {
    const expected = createHmac("sha256", signingKey()).update(payload).digest();
    const received = Buffer.from(signature, "base64url");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
    const email = Buffer.from(payload, "base64url").toString("utf8");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email !== email.toLowerCase()) return null;
    return email;
  } catch {
    return null;
  }
}
