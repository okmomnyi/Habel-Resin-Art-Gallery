import { createHmac, timingSafeEqual } from "node:crypto";

/** Generic HMAC-SHA256 verifier; adapt header parsing/canonicalization to provider documentation. */
export function verifyHmacSha256(rawBody: Uint8Array, signature: string | null, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  const normalized = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  if (!/^[a-f0-9]{64}$/i.test(normalized)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(normalized, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
