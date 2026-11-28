import { scrypt as scryptCallback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient, UserRole } from "../src/generated/prisma/index.js";

const scrypt = promisify(scryptCallback);
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim();
const password = process.env.ADMIN_INITIAL_PASSWORD;
const encodedMfaKey = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
delete process.env.ADMIN_INITIAL_PASSWORD;

const mfaKey = encodedMfaKey ? Buffer.from(encodedMfaKey, "base64url") : Buffer.alloc(0);
const mfaKeyValid = Boolean(encodedMfaKey && /^[A-Za-z0-9_-]{43,44}$/.test(encodedMfaKey) && mfaKey.length === 32);
if (!process.env.DATABASE_URL || !email || !name || !password || password.length < 16 || !mfaKeyValid) {
  console.error("Set DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME, ADMIN_TOTP_ENCRYPTION_KEY (32 random bytes, base64url) and ADMIN_INITIAL_PASSWORD (at least 16 characters) in a private environment before running bootstrap.");
  process.exit(2);
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
try {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const passwordHash = `scrypt$32768$8$1$${salt.toString("base64url")}$${Buffer.from(derived).toString("base64url")}`;
  await prisma.$transaction(async (tx) => {
    const admins = await tx.user.count({ where: { role: UserRole.ADMIN } });
    if (admins > 0) throw new Error("An administrator already exists; bootstrap is first-admin-only.");
    await tx.user.create({
      data: { name, email, passwordHash, role: UserRole.ADMIN, emailVerifiedAt: new Date() },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  console.log(`Created the first administrator for ${email}. Next sign in and immediately enroll TOTP; admin access remains blocked until enrollment is confirmed.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Admin bootstrap failed.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
