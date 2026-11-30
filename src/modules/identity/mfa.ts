import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { brandName } from "../../lib/brand.ts";

const AAD = Buffer.from("atelier-admin-totp:v1", "utf8");

function encryptionKey(): Buffer {
  const encoded = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  if (!encoded || !/^[A-Za-z0-9_-]{43,44}$/.test(encoded)) {
    throw new Error("ADMIN_TOTP_ENCRYPTION_KEY must be a base64url encoded 32-byte key");
  }
  const key = Buffer.from(encoded, "base64url");
  if (key.length !== 32) throw new Error("ADMIN_TOTP_ENCRYPTION_KEY must decode to exactly 32 bytes");
  return key;
}

export function encryptTotpSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `totp:v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptTotpSecret(reference: string): string {
  const parts = reference.split(":");
  if (parts.length !== 5 || parts[0] !== "totp" || parts[1] !== "v1") throw new Error("Unsupported encrypted TOTP secret format");
  const [, , ivText, tagText, ciphertextText] = parts;
  const iv = Buffer.from(ivText, "base64url");
  const tag = Buffer.from(tagText, "base64url");
  const ciphertext = Buffer.from(ciphertextText, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length < 16) throw new Error("Malformed encrypted TOTP secret");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function totpUri(secret: string, accountName: string): string {
  const label = encodeURIComponent(`${brandName}:${accountName}`);
  const query = new URLSearchParams({ secret, issuer: brandName, algorithm: "SHA1", digits: "6", period: "30" });
  return `otpauth://totp/${label}?${query.toString()}`;
}

export function verifyTotp(secret: string, code: string, now = Date.now()): boolean {
  return findTotpCounter(secret, code, now) !== null;
}

export function findTotpCounter(secret: string, code: string, now = Date.now()): bigint | null {
  if (!/^\d{6}$/.test(code)) return null;
  let key: Buffer;
  try {
    key = base32Decode(secret);
  } catch {
    return null;
  }
  const counter = Math.floor(now / 30_000);
  for (const drift of [-1, 0, 1]) {
    const expected = totpAt(key, counter + drift);
    const supplied = Buffer.from(code, "ascii");
    if (timingSafeEqual(expected, supplied)) return BigInt(counter + drift);
  }
  return null;
}

export function totpCodeForCounter(secret: string, counter: bigint): string {
  return totpAt(base32Decode(secret), Number(counter)).toString("ascii");
}

export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const raw = randomBytes(10).toString("hex").toUpperCase();
    return raw.match(/.{1,5}/g)!.join("-");
  });
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replaceAll("-", "");
  if (!/^[A-F0-9]{20}$/.test(normalized)) throw new Error("Invalid recovery code format");
  return `recovery:v1:${createHmac("sha256", encryptionKey()).update(normalized).digest("hex")}`;
}

export function matchesRecoveryCode(code: string, stored: string): boolean {
  try {
    const candidate = Buffer.from(hashRecoveryCode(code).split(":")[2], "hex");
    const expected = Buffer.from(stored.split(":")[2] ?? "", "hex");
    return stored.startsWith("recovery:v1:") && candidate.length === 32 && expected.length === 32 && timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function totpAt(key: Buffer, counter: number): Buffer {
  if (counter < 0) return Buffer.alloc(6, 0x30);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) | ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return Buffer.from(String(binary % 1_000_000).padStart(6, "0"), "ascii");
}

function base32Encode(input: Buffer): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(value: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const normalized = value.toUpperCase().replace(/=+$/, "");
  if (!normalized || !/^[A-Z2-7]+$/.test(normalized)) throw new Error("Invalid base32 secret");
  let bits = 0;
  let accumulator = 0;
  const output: number[] = [];
  for (const character of normalized) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error("Invalid base32 secret");
    accumulator = (accumulator << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      output.push((accumulator >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}
