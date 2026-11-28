import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  findTotpCounter,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  matchesRecoveryCode,
  totpCodeForCounter,
  verifyTotp,
} from "./mfa.ts";

test("TOTP encryption requires a configured 32-byte key", () => {
  const previous = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  delete process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  assert.throws(() => encryptTotpSecret("secret"), /ADMIN_TOTP_ENCRYPTION_KEY/);
  if (previous) process.env.ADMIN_TOTP_ENCRYPTION_KEY = previous;
});

test("AES-GCM TOTP secret round-trips and rejects tampering", () => {
  process.env.ADMIN_TOTP_ENCRYPTION_KEY = randomBytes(32).toString("base64url");
  const secret = generateTotpSecret();
  const encrypted = encryptTotpSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptTotpSecret(encrypted), secret);
  const parts = encrypted.split(":");
  parts[4] = `${parts[4][0] === "A" ? "B" : "A"}${parts[4].slice(1)}`;
  assert.throws(() => decryptTotpSecret(parts.join(":")));
});

test("TOTP accepts the current and adjacent 30-second windows only", () => {
  const secret = generateTotpSecret();
  const now = 1_700_000_000_000;
  const counter = BigInt(Math.floor(now / 30_000));
  const current = totpCodeForCounter(secret, counter);
  assert.equal(findTotpCounter(secret, current, now), counter);
  assert.equal(verifyTotp(secret, totpCodeForCounter(secret, counter - 1n), now), true);
  assert.equal(verifyTotp(secret, totpCodeForCounter(secret, counter + 1n), now), true);
  assert.equal(verifyTotp(secret, "000000", now + 180_000), false);
});

test("TOTP output interoperates with the RFC 6238 SHA-1 test vector", () => {
  const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // ASCII "12345678901234567890"
  assert.equal(totpCodeForCounter(rfcSecret, 1n), "287082");
  assert.equal(findTotpCounter(rfcSecret, "287082", 59_000), 1n);
});

test("recovery codes are high entropy and persist only as keyed hashes", () => {
  process.env.ADMIN_TOTP_ENCRYPTION_KEY = randomBytes(32).toString("base64url");
  const [code] = generateRecoveryCodes(1);
  const digest = hashRecoveryCode(code);
  assert.match(code, /^[A-F0-9]{5}(-[A-F0-9]{5}){3}$/);
  assert.match(digest, /^recovery:v1:[a-f0-9]{64}$/);
  assert.equal(digest.includes(code.replaceAll("-", "")), false);
  assert.equal(matchesRecoveryCode(code, digest), true);
  const altered = `${code.slice(0, -1)}${code.endsWith("0") ? "1" : "0"}`;
  assert.equal(matchesRecoveryCode(altered, digest), false);
});
