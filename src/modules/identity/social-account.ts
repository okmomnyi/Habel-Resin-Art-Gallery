import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { newOpaqueToken, sha256, verifyPassword } from "./crypto";
import { IdentityError, normalizeEmail, prepareSession, setSessionCookie } from "./service";
import type { verifiedSocialIdentity } from "./clerk-social";

const cookie = process.env.NODE_ENV === "production" ? "__Host-habel_social" : "habel_social";
const expired = () => new IdentityError("SOCIAL_EXPIRED", "This sign-in has ended. Start again with Google or Apple.", 401);
const denied = () => new IdentityError("SOCIAL_LINK_DENIED", "Use the verified customer account’s current email and password. Staff must use staff sign-in.", 403);
export const completeSocialSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("continue") }).strict(),
  z.object({ action: z.literal("create") }).strict(),
  z.object({ action: z.literal("link"), email: z.email().max(254).transform(normalizeEmail), password: z.string().min(1).max(128) }).strict(),
]);

export async function issueSocialTicket(identity: Awaited<ReturnType<typeof verifiedSocialIdentity>>) {
  const raw = newOpaqueToken();
  const { sessionId, ...profile } = identity;
  const now = new Date();
  const created = await prisma.$transaction(async tx => {
    await tx.socialSignInTicket.deleteMany({ where: { expiresAt: { lte: now } } });
    if (profile.expiresAt <= now) throw expired();
    return tx.socialSignInTicket.createMany({ data: { ...profile, tokenHash: sha256(raw), sessionHash: sha256(`${profile.issuer}\n${sessionId}`) }, skipDuplicates: true });
  });
  if (!created.count) throw expired();
  (await cookies()).set(cookie, raw, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: profile.expiresAt });
}

async function ticketHash() {
  const raw = (await cookies()).get(cookie)?.value;
  if (!raw) throw expired();
  return sha256(raw);
}

export async function discardSocialTicket() {
  const jar = await cookies(), raw = jar.get(cookie)?.value;
  if (!raw) return;
  await prisma.socialSignInTicket.updateMany({ where: { tokenHash: sha256(raw), consumedAt: null }, data: { consumedAt: new Date() } });
  jar.delete(cookie);
}

export async function socialAccountChoice() {
  const ticket = await prisma.socialSignInTicket.findFirst({ where: { tokenHash: await ticketHash(), consumedAt: null, expiresAt: { gt: new Date() } } });
  if (!ticket) throw expired();
  const [link, match] = await Promise.all([
    prisma.socialIdentity.findUnique({ where: { issuer_subject: { issuer: ticket.issuer, subject: ticket.subject } }, select: { user: { select: { role: true } } } }),
    prisma.user.findUnique({ where: { email: ticket.email }, select: { role: true } }),
  ]);
  if (link?.user.role === "ADMIN" || match?.role === "ADMIN") throw denied();
  return { email: ticket.email, linked: !!link, existing: !!match };
}

export async function completeSocialAccount(input: z.infer<typeof completeSocialSchema>) {
  const tokenHash = await ticketHash();
  const session = await prisma.$transaction(async tx => {
    const now = new Date();
    const claimed = await tx.socialSignInTicket.updateMany({ where: { tokenHash, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } });
    if (!claimed.count) throw expired();
    const { issuer, subject, email, name } = await tx.socialSignInTicket.findUniqueOrThrow({ where: { tokenHash } });
    const link = await tx.socialIdentity.findUnique({ where: { issuer_subject: { issuer, subject } }, select: { user: { select: { id: true, role: true } } } });
    const matched = await tx.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (matched?.role === "ADMIN" || link?.user.role === "ADMIN") throw denied();
    let userId: string;
    if (link && input.action === "continue") {
      userId = link.user.id;
    } else if (!link && input.action === "link") {
      const owner = await tx.user.findUnique({ where: { email: input.email } });
      if (!owner?.passwordHash || !owner.emailVerifiedAt || owner.role !== "CUSTOMER" || (matched && owner.id !== matched.id) ||
          !await verifyPassword(input.password, owner.passwordHash)) throw denied();
      userId = owner.id;
    } else if (!link && !matched && input.action === "create") {
      userId = (await tx.user.create({ data: { email, name, emailVerifiedAt: now, role: "CUSTOMER" }, select: { id: true } })).id;
    } else {
      throw new IdentityError("SOCIAL_ACCOUNT_CHANGED", "Refresh this page and choose how to continue. Existing accounts must be linked, not replaced.", 409);
    }
    if (!link) await tx.socialIdentity.create({ data: { issuer, subject, userId } });
    const result = prepareSession(userId, "social");
    await tx.session.create({ data: result.data });
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      throw new IdentityError("SOCIAL_ACCOUNT_CHANGED", "Your account changed during sign-in. Refresh and try again.", 409);
    }
    throw error;
  });
  await setSessionCookie(session);
  (await cookies()).delete(cookie);
}
