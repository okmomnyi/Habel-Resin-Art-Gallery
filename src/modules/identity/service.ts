import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import { AdminFactorType, NotificationType, Prisma, UserRole } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireCustomer, type Actor } from "@/lib/security/authorization";
import { newOpaqueToken, hashPassword, sha256, verifyPassword } from "./crypto";
import { identityEmailTemplate, sendIdentityEmail } from "./notifications";
import { emailVerificationUrl } from "./verification-link";
import { appUrl } from "@/lib/app-url";
export { appUrl };
import type { RegistrationResult } from "./registration-outcome";
import { decryptTotpSecret, encryptTotpSecret, findTotpCounter, generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, matchesRecoveryCode, totpUri } from "./mfa";

const SESSION_COOKIE = "__Host-resin_session";
const DEVELOPMENT_SESSION_COOKIE = "resin_session";
const SESSION_DAYS = 14;
const VERIFICATION_HOURS = 24;
const RESET_MINUTES = 30;
const ADMIN_CHALLENGE_MINUTES = 15;
const MFA_VALID_HOURS = 12;
const ENROLLMENT_AUTH_MINUTES = 10;
const TOKEN_PURPOSE_VERIFY = "EMAIL_VERIFICATION";
const TOKEN_PURPOSE_RESET = "PASSWORD_RESET";

export class IdentityError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) {
    super(message);
    this.name = "IdentityError";
  }
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? SESSION_COOKIE : DEVELOPMENT_SESSION_COOKIE;
}

export function prepareSession(userId: string, method: "password" | "social", limitedAdmin = false) {
  const rawToken = newOpaqueToken();
  const now = new Date();
  const cookieExpiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const expiresAt = limitedAdmin
    ? new Date(now.getTime() + ADMIN_CHALLENGE_MINUTES * 60 * 1000)
    : cookieExpiresAt;
  return { rawToken, cookieExpiresAt, data: { userId, tokenHash: sha256(rawToken), expiresAt, passwordVerifiedAt: method === "password" ? now : null } };
}

export async function setSessionCookie({ rawToken, cookieExpiresAt }: ReturnType<typeof prepareSession>) {
  const jar = await cookies();
  jar.set(sessionCookieName(), rawToken, cookieOptions(cookieExpiresAt));
}

export async function createSession(userId: string, options: { limitedAdmin?: boolean } = {}): Promise<void> {
  const session = prepareSession(userId, "password", options.limitedAdmin);
  await prisma.session.create({ data: session.data });
  await setSessionCookie(session);
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const cookieName = sessionCookieName();
  const rawToken = jar.get(cookieName)?.value;
  if (rawToken) await prisma.session.deleteMany({ where: { tokenHash: sha256(rawToken) } });
  jar.delete(cookieName);
}

async function getCurrentSessionRecord() {
  const rawToken = (await cookies()).get(sessionCookieName())?.value;
  if (!rawToken) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(rawToken) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } });
    return null;
  }
  if (session.user.role === UserRole.ADMIN && !session.passwordVerifiedAt) return null;
  return session;
}

export async function getCurrentAdminSession() {
  const session = await getCurrentSessionRecord();
  if (!session || session.user.role !== UserRole.ADMIN) return null;
  return session;
}

export const getCurrentActor = cache(async (): Promise<Actor | null> => {
  const session = await getCurrentSessionRecord();
  if (!session) return null;
  const now = Date.now();
  const mfaAt = session.secondFactorVerifiedAt?.getTime();
  const mfaIsFresh = mfaAt !== undefined && mfaAt <= now && now - mfaAt < MFA_VALID_HOURS * 60 * 60 * 1000;
  const hasVerifiedTotp = session.user.role === UserRole.ADMIN && session.user.twoFactorEnabled && mfaIsFresh
    ? Boolean(await prisma.adminAuthFactor.findFirst({
      where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: { not: null }, consumedAt: null },
      select: { id: true },
    }))
    : false;
  return {
    userId: session.user.id,
    role: session.user.role,
    secondFactorVerified: hasVerifiedTotp,
  };
});

export async function requireSignedInActor(): Promise<Actor> {
  return requireCustomer(await getCurrentActor());
}

export async function requireVerifiedCustomer(): Promise<Actor> {
  const actor = await requireSignedInActor();
  const user = await prisma.user.findUnique({ where: { id: actor.userId }, select: { emailVerifiedAt: true } });
  if (!user?.emailVerifiedAt) throw new IdentityError("EMAIL_NOT_VERIFIED", "Verify your email before continuing", 403);
  return actor;
}

export async function registerUser(input: { name: string; email: string; password: string }): Promise<RegistrationResult> {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.emailVerifiedAt) return { status: "already_registered" as const, emailDelivery: "not_attempted" as const };
    const verification = await requestEmailVerification(email);
    return verification.emailDelivery === "not_attempted"
      ? { status: "already_registered" as const, emailDelivery: "not_attempted" as const }
      : { status: "verification_resent" as const, emailDelivery: verification.emailDelivery };
  }

  const rawToken = newOpaqueToken();
  const expiresAt = new Date(Date.now() + VERIFICATION_HOURS * 60 * 60 * 1000);
  let user: { id: string };
  try {
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { name: input.name.trim(), email, passwordHash, role: UserRole.CUSTOMER },
      });
      await tx.verificationToken.create({
        data: { email, purpose: TOKEN_PURPOSE_VERIFY, tokenHash: sha256(rawToken), expiresAt },
      });
      return created;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const racedUser = await prisma.user.findUnique({ where: { email }, select: { emailVerifiedAt: true } });
      if (!racedUser) throw error;
      if (racedUser.emailVerifiedAt) return { status: "already_registered" as const, emailDelivery: "not_attempted" as const };
      const verification = await requestEmailVerification(email);
      return verification.emailDelivery === "not_attempted"
        ? { status: "already_registered" as const, emailDelivery: "not_attempted" as const }
        : { status: "verification_resent" as const, emailDelivery: verification.emailDelivery };
    }
    throw error;
  }
  const url = emailVerificationUrl(appUrl(), rawToken);
  const emailDelivery = await sendVerificationEmail({
    to: email,
    userId: user.id,
    type: NotificationType.ACCOUNT_VERIFICATION,
    subject: "Activate your Habel Accessories account",
    ...identityEmailTemplate("Activate your account", "Confirm your email address to activate your Habel Accessories account.", url, "Activate my account"),
  });
  return { status: "created" as const, emailDelivery };
}

export async function loginUser(emailInput: string, password: string): Promise<{ requiresSecondFactor: boolean; emailVerified: boolean; requiresEnrollment?: boolean }> {
  const email = normalizeEmail(emailInput);
  const user = await prisma.user.findUnique({ where: { email } });
  // Verify a fixed dummy hash path for unknown addresses to reduce timing-based enumeration.
  const dummyHash = `scrypt$32768$8$1$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;
  const verified = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!user?.passwordHash || !verified) throw new IdentityError("INVALID_CREDENTIALS", "Email or password is incorrect", 401);
  if (user.role === UserRole.ADMIN) {
    await createSession(user.id, { limitedAdmin: true });
    return { requiresSecondFactor: true, requiresEnrollment: !user.twoFactorEnabled, emailVerified: Boolean(user.emailVerifiedAt) };
  }
  await createSession(user.id);
  return { requiresSecondFactor: false, emailVerified: Boolean(user.emailVerifiedAt) };
}

export async function requestEmailVerification(emailInput: string) {
  const email = normalizeEmail(emailInput);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.emailVerifiedAt) return { accepted: true as const, emailDelivery: "not_attempted" as const };
  const rawToken = newOpaqueToken();
  const expiresAt = new Date(Date.now() + VERIFICATION_HOURS * 60 * 60 * 1000);
  await prisma.$transaction([
    prisma.verificationToken.updateMany({ where: { email, purpose: TOKEN_PURPOSE_VERIFY, consumedAt: null }, data: { consumedAt: new Date() } }),
    prisma.verificationToken.create({ data: { email, purpose: TOKEN_PURPOSE_VERIFY, tokenHash: sha256(rawToken), expiresAt } }),
  ]);
  const url = emailVerificationUrl(appUrl(), rawToken);
  const emailDelivery = await sendVerificationEmail({
    to: email,
    userId: user.id,
    type: NotificationType.ACCOUNT_VERIFICATION,
    subject: "Activate your Habel Accessories account",
    ...identityEmailTemplate("Activate your account", "Confirm your email address to activate your Habel Accessories account.", url, "Activate my account"),
  });
  return { accepted: true as const, emailDelivery };
}

async function sendVerificationEmail(message: Parameters<typeof sendIdentityEmail>[0]): Promise<"sent" | "unavailable" | "failed"> {
  try {
    return await sendIdentityEmail(message);
  } catch (error) {
    console.error("Verification email attempt failed", error instanceof Error ? error.name : "UnknownError");
    return "failed";
  }
}

export async function verifyEmail(rawToken: string): Promise<void> {
  const tokenHash = sha256(rawToken);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const token = await tx.verificationToken.findUnique({ where: { tokenHash } });
    if (!token || token.purpose !== TOKEN_PURPOSE_VERIFY || token.consumedAt || token.expiresAt <= now) {
      throw new IdentityError("INVALID_OR_EXPIRED_TOKEN", "This verification link is invalid or has expired", 400);
    }
    await tx.user.update({ where: { email: token.email }, data: { emailVerifiedAt: now } });
    const consumed = await tx.verificationToken.updateMany({ where: { id: token.id, consumedAt: null }, data: { consumedAt: now } });
    if (consumed.count !== 1) throw new IdentityError("INVALID_OR_EXPIRED_TOKEN", "This verification link has already been used", 400);
  });
}

async function requireLimitedAdminSession() {
  const session = await getCurrentAdminSession();
  if (!session) throw new IdentityError("ADMIN_FIRST_FACTOR_REQUIRED", "Sign in with an administrator account first", 401);
  if (!session.passwordVerifiedAt) throw new IdentityError("ADMIN_FIRST_FACTOR_REQUIRED", "Sign in with an administrator account first", 401);
  return session;
}

export async function getAdminMfaStatus() {
  const session = await requireLimitedAdminSession();
  const verifiedTotp = await prisma.adminAuthFactor.findFirst({
    where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: { not: null }, consumedAt: null },
    select: { id: true },
  });
  const mfaAt = session.secondFactorVerifiedAt?.getTime();
  const secondFactorVerified = Boolean(mfaAt && mfaAt <= Date.now() && Date.now() - mfaAt < MFA_VALID_HOURS * 60 * 60 * 1000);
  return {
    secondFactorVerified,
    needsEnrollment: !verifiedTotp,
    passwordVerificationFresh: Date.now() - session.passwordVerifiedAt!.getTime() <= ENROLLMENT_AUTH_MINUTES * 60 * 1000,
  };
}

export async function beginAdminMfaEnrollment(): Promise<{ secret: string; otpauthUri: string }> {
  const session = await requireLimitedAdminSession();
  const now = new Date();
  if (now.getTime() - session.passwordVerifiedAt!.getTime() > ENROLLMENT_AUTH_MINUTES * 60 * 1000) {
    throw new IdentityError("RECENT_PASSWORD_REQUIRED", "Sign in again before setting up an authenticator", 403);
  }
  const active = await prisma.adminAuthFactor.findFirst({
    where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: { not: null }, consumedAt: null },
  });
  if (active) throw new IdentityError("MFA_ALREADY_ENROLLED", "An authenticator is already enrolled", 409);
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { email: true, twoFactorEnabled: true } });
  if (!user || user.twoFactorEnabled) throw new IdentityError("MFA_STATE_INVALID", "Administrator security state needs owner recovery", 409);

  let secret: string;
  let encryptedSecret: string;
  try {
    secret = generateTotpSecret();
    encryptedSecret = encryptTotpSecret(secret);
  } catch {
    throw new IdentityError("MFA_CONFIGURATION_ERROR", "Administrator authenticator setup is unavailable", 503);
  }
  try {
    await prisma.$transaction(async (tx) => {
      const activeTotp = await tx.adminAuthFactor.findFirst({
        where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: { not: null }, consumedAt: null },
      });
      if (activeTotp) throw new IdentityError("MFA_ALREADY_ENROLLED", "An authenticator is already enrolled", 409);
      const pending = await tx.adminAuthFactor.findFirst({
        where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: null, consumedAt: null },
      });
      if (pending) {
        await tx.adminAuthFactor.update({ where: { id: pending.id }, data: { encryptedSecretReference: encryptedSecret, createdAt: now } });
      } else {
        await tx.adminAuthFactor.create({
          data: { userId: session.userId, factorType: AdminFactorType.TOTP, encryptedSecretReference: encryptedSecret },
        });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new IdentityError("MFA_ENROLLMENT_CONFLICT", "Authenticator setup changed. Start again.", 409);
    }
    throw error;
  }
  return { secret, otpauthUri: totpUri(secret, user.email) };
}

export async function confirmAdminMfaEnrollment(code: string): Promise<string[]> {
  const session = await requireLimitedAdminSession();
  const now = new Date();
  if (now.getTime() - session.passwordVerifiedAt!.getTime() > ENROLLMENT_AUTH_MINUTES * 60 * 1000) {
    throw new IdentityError("RECENT_PASSWORD_REQUIRED", "Sign in again before setting up an authenticator", 403);
  }
  const pending = await prisma.adminAuthFactor.findFirst({
    where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: null, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!pending) throw new IdentityError("MFA_ENROLLMENT_NOT_STARTED", "Start authenticator setup first", 409);
  let secret: string;
  try {
    secret = decryptTotpSecret(pending.encryptedSecretReference);
  } catch {
    throw new IdentityError("MFA_CONFIGURATION_ERROR", "Administrator authenticator setup is unavailable", 503);
  }
  const matchedCounter = findTotpCounter(secret, code, now.getTime());
  if (matchedCounter === null) throw new IdentityError("INVALID_MFA_CODE", "That authenticator code is not valid", 401);

  const recoveryCodes = generateRecoveryCodes();
  let hashedCodes: string[];
  try {
    hashedCodes = recoveryCodes.map(hashRecoveryCode);
  } catch {
    throw new IdentityError("MFA_CONFIGURATION_ERROR", "Administrator authenticator setup is unavailable", 503);
  }
  await prisma.$transaction(async (tx) => {
    const marked = await tx.adminAuthFactor.updateMany({
      where: { id: pending.id, userId: session.userId, encryptedSecretReference: pending.encryptedSecretReference, verifiedAt: null, consumedAt: null },
      data: { verifiedAt: now, lastTotpCounter: matchedCounter },
    });
    if (marked.count !== 1) throw new IdentityError("MFA_ENROLLMENT_CONFLICT", "Authenticator setup has changed; start again", 409);
    await tx.adminAuthFactor.createMany({
      data: hashedCodes.map((hash) => ({ userId: session.userId, factorType: AdminFactorType.RECOVERY_CODE, encryptedSecretReference: hash })),
    });
    await tx.user.update({ where: { id: session.userId }, data: { twoFactorEnabled: true, twoFactorVerifiedAt: now } });
    const updated = await tx.session.updateMany({
      where: { id: session.id, userId: session.userId, expiresAt: { gt: now } },
      data: { secondFactorVerifiedAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000) },
    });
    if (updated.count !== 1) throw new IdentityError("ADMIN_SESSION_EXPIRED", "Sign in again to continue", 401);
  });
  return recoveryCodes;
}

export async function verifyAdminMfaChallenge(code: string): Promise<void> {
  const session = await requireLimitedAdminSession();
  const now = new Date();
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { twoFactorEnabled: true } });
  if (!user?.twoFactorEnabled) throw new IdentityError("MFA_ENROLLMENT_REQUIRED", "Set up an authenticator before continuing", 403);

  const factor = await prisma.adminAuthFactor.findFirst({
    where: { userId: session.userId, factorType: AdminFactorType.TOTP, verifiedAt: { not: null }, consumedAt: null },
  });
  let authenticated = false;
  let matchedCounter: bigint | null = null;
  if (factor) {
    try {
      matchedCounter = findTotpCounter(decryptTotpSecret(factor.encryptedSecretReference), code, now.getTime());
      authenticated = matchedCounter !== null;
    } catch {
      throw new IdentityError("MFA_CONFIGURATION_ERROR", "Administrator authenticator verification is unavailable", 503);
    }
  }

  let recoveryFactorId: string | null = null;
  if (!authenticated) {
    const recoveryFactors = await prisma.adminAuthFactor.findMany({
      where: { userId: session.userId, factorType: AdminFactorType.RECOVERY_CODE, consumedAt: null },
      select: { id: true, encryptedSecretReference: true },
    });
    for (const candidate of recoveryFactors) {
      if (matchesRecoveryCode(code, candidate.encryptedSecretReference)) {
        recoveryFactorId = candidate.id;
        authenticated = true;
        break;
      }
    }
  }
  if (!authenticated) throw new IdentityError("INVALID_MFA_CODE", "That authenticator or recovery code is not valid", 401);

  const acceptedCounter = matchedCounter;
  await prisma.$transaction(async (tx) => {
    if (factor && acceptedCounter !== null) {
      const claimed = await tx.adminAuthFactor.updateMany({
        where: { id: factor.id, OR: [{ lastTotpCounter: null }, { lastTotpCounter: { lt: acceptedCounter } }] },
        data: { lastTotpCounter: acceptedCounter },
      });
      if (claimed.count !== 1) throw new IdentityError("INVALID_MFA_CODE", "That authenticator code has already been used", 401);
    }
    if (recoveryFactorId) {
      const consumed = await tx.adminAuthFactor.updateMany({
        where: { id: recoveryFactorId, userId: session.userId, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) throw new IdentityError("INVALID_MFA_CODE", "That recovery code has already been used", 401);
    }
    const updated = await tx.session.updateMany({
      where: { id: session.id, userId: session.userId, expiresAt: { gt: now } },
      data: { secondFactorVerifiedAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000) },
    });
    if (updated.count !== 1) throw new IdentityError("ADMIN_SESSION_EXPIRED", "Sign in again to continue", 401);
    await tx.user.update({ where: { id: session.userId }, data: { twoFactorVerifiedAt: now } });
  });
}

export async function requestPasswordReset(emailInput: string) {
  const email = normalizeEmail(emailInput);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return { accepted: true as const, emailDelivery: "not_attempted" as const };
  const rawToken = newOpaqueToken();
  const expiresAt = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
  await prisma.$transaction([
    prisma.verificationToken.updateMany({ where: { email, purpose: TOKEN_PURPOSE_RESET, consumedAt: null }, data: { consumedAt: new Date() } }),
    prisma.verificationToken.create({ data: { email, purpose: TOKEN_PURPOSE_RESET, tokenHash: sha256(rawToken), expiresAt } }),
  ]);
  const url = new URL("/auth/reset-password", appUrl());
  url.searchParams.set("token", rawToken);
  const emailDelivery = await sendIdentityEmail({
    to: email,
    userId: user.id,
    type: NotificationType.PASSWORD_RESET,
    subject: "Reset your Habel Accessories password",
    ...identityEmailTemplate("Reset your password", "Use this link within 30 minutes to choose a new password.", url.toString(), "Reset my password"),
  });
  return { accepted: true as const, emailDelivery };
}

export async function resetPassword(rawToken: string, password: string): Promise<void> {
  const tokenHash = sha256(rawToken);
  const passwordHash = await hashPassword(password);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const token = await tx.verificationToken.findUnique({ where: { tokenHash } });
    if (!token || token.purpose !== TOKEN_PURPOSE_RESET || token.consumedAt || token.expiresAt <= now) {
      throw new IdentityError("INVALID_OR_EXPIRED_TOKEN", "This reset link is invalid or has expired", 400);
    }
    const consumed = await tx.verificationToken.updateMany({ where: { id: token.id, consumedAt: null }, data: { consumedAt: now } });
    if (consumed.count !== 1) throw new IdentityError("INVALID_OR_EXPIRED_TOKEN", "This reset link has already been used", 400);
    const user = await tx.user.update({ where: { email: token.email }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
  const jar = await cookies();
  jar.delete(sessionCookieName());
}

export async function getAccount() {
  const actor = await requireSignedInActor();
  const user = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { id: true, name: true, email: true, phone: true, emailVerifiedAt: true, createdAt: true },
  });
  if (!user) throw new AuthorizationError("UNAUTHENTICATED");
  return user;
}

export async function updateProfile(actor: Actor, input: { name?: string; phone?: string | null }) {
  const data: Prisma.UserUpdateInput = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.phone !== undefined) data.phone = input.phone?.trim() || null;
  return prisma.user.update({
    where: { id: actor.userId },
    data,
    select: { id: true, name: true, email: true, phone: true, emailVerifiedAt: true },
  });
}

export async function listAddresses(actor: Actor) {
  return prisma.address.findMany({ where: { userId: actor.userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
}

export type AddressInput = {
  recipientName: string;
  phone: string;
  county: string;
  town: string;
  area?: string;
  street?: string;
  building?: string;
  deliveryInstructions?: string;
  isDefault?: boolean;
};

export async function createAddress(actor: Actor, input: AddressInput) {
  return prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.address.updateMany({ where: { userId: actor.userId }, data: { isDefault: false } });
    const count = await tx.address.count({ where: { userId: actor.userId } });
    return tx.address.create({
      data: {
        ...input,
        isDefault: count === 0 || input.isDefault === true,
        recipientName: input.recipientName.trim(),
        phone: input.phone.trim(),
        county: input.county.trim(),
        town: input.town.trim(),
        area: input.area?.trim() || null,
        street: input.street?.trim() || null,
        building: input.building?.trim() || null,
        deliveryInstructions: input.deliveryInstructions?.trim() || null,
        userId: actor.userId,
      },
    });
  });
}

export async function updateAddress(actor: Actor, addressId: string, input: Partial<AddressInput>) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.address.findFirst({ where: { id: addressId, userId: actor.userId } });
    if (!current) throw new IdentityError("ADDRESS_NOT_FOUND", "Address not found", 404);
    if (input.isDefault) await tx.address.updateMany({ where: { userId: actor.userId }, data: { isDefault: false } });
    const data: Prisma.AddressUpdateInput = {};
    if (input.recipientName !== undefined) data.recipientName = input.recipientName.trim();
    if (input.phone !== undefined) data.phone = input.phone.trim();
    if (input.county !== undefined) data.county = input.county.trim();
    if (input.town !== undefined) data.town = input.town.trim();
    if (input.area !== undefined) data.area = input.area.trim() || null;
    if (input.street !== undefined) data.street = input.street.trim() || null;
    if (input.building !== undefined) data.building = input.building.trim() || null;
    if (input.deliveryInstructions !== undefined) data.deliveryInstructions = input.deliveryInstructions.trim() || null;
    if (input.isDefault !== undefined) data.isDefault = input.isDefault;
    return tx.address.update({ where: { id: addressId }, data });
  });
}

export async function deleteAddress(actor: Actor, addressId: string) {
  await prisma.$transaction(async (tx) => {
    const address = await tx.address.findFirst({ where: { id: addressId, userId: actor.userId } });
    if (!address) throw new IdentityError("ADDRESS_NOT_FOUND", "Address not found", 404);
    await tx.address.delete({ where: { id: address.id } });
    if (address.isDefault) {
      const next = await tx.address.findFirst({ where: { userId: actor.userId }, orderBy: { createdAt: "asc" } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}
