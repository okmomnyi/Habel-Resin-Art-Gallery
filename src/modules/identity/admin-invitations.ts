import "server-only";

import { NotificationType, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { AuthorizationError } from "@/lib/security/authorization";
import { requireAdminActor } from "@/modules/admin/auth";
import { isStudioOwner, type AcceptInviteInput } from "./admin-invitation-policy";
import { hashPassword, newOpaqueToken, sha256, verifyPassword } from "./crypto";
import { identityEmailTemplate, sendIdentityEmail } from "./notifications";
import { appUrl, createSession, IdentityError } from "./service";

const day = 24 * 60 * 60 * 1000;
const purposeFor = (ownerId: string) => `ADMIN_INVITATION:${ownerId}`;
const invalidInvite = () => new IdentityError("INVALID_INVITATION", "This invitation is invalid, expired or no longer active. Ask the studio owner for a new one.", 400);
const accountChanged = () => new IdentityError("INVITED_ACCOUNT_CHANGED", "The account for this email has changed. Reopen the invitation from your email.", 409);

export async function requireInvitationOwner() {
  const actor = await requireAdminActor();
  if (!isStudioOwner(actor)) throw new AuthorizationError("FORBIDDEN");
  return actor;
}

export async function sendAdminInvitation(ownerId: string, email: string) {
  const rawToken = newOpaqueToken();
  const url = new URL("/auth/admin-invite", appUrl());
  url.hash = new URLSearchParams({ token: rawToken }).toString();
  const purpose = purposeFor(ownerId);
  const invite = await prisma.$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { email }, select: { role: true } });
    if (user?.role === "ADMIN") throw new IdentityError("ALREADY_ADMIN", "This person is already an administrator.", 409);
    const now = new Date();
    await tx.verificationToken.updateMany({ where: { email, purpose, consumedAt: null }, data: { consumedAt: now } });
    const row = await tx.verificationToken.create({ data: { email, purpose, tokenHash: sha256(rawToken), expiresAt: new Date(now.getTime() + day) }, select: { id: true } });
    await tx.auditLog.create({ data: { actorId: ownerId, action: "ADMIN_INVITATION_ISSUED", entityType: "AdminInvitation", entityId: row.id } });
    return row;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new IdentityError("INVITATION_CONFLICT", "Another invitation changed at the same time. Refresh the team page and try again.", 409);
    }
    throw error;
  });

  let delivered = false;
  try {
    const delivery = await sendIdentityEmail({
      to: email, type: NotificationType.OTHER, subject: "Invitation to administer Habel Accessories",
      ...identityEmailTemplate("Join the studio team", "The studio owner has invited you to become an administrator. This personal link expires in 24 hours. You will need a password and an authenticator app. Do not forward this email.", url.toString(), "Review invitation"),
    });
    delivered = delivery === "sent";
    if (!delivered) throw new IdentityError("INVITATION_NOT_SENT", "The invitation could not be emailed. Check the studio email configuration and try again.", 503);
  } finally {
    if (!delivered) await prisma.verificationToken.updateMany({ where: { id: invite.id, consumedAt: null }, data: { consumedAt: new Date() } });
  }
}

export async function revokeAdminInvitation(ownerId: string, id: string) {
  await prisma.$transaction(async tx => {
    const now = new Date();
    const revoked = await tx.verificationToken.updateMany({ where: { id, purpose: purposeFor(ownerId), consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } });
    if (revoked.count !== 1) throw invalidInvite();
    await tx.auditLog.create({ data: { actorId: ownerId, action: "ADMIN_INVITATION_REVOKED", entityType: "AdminInvitation", entityId: id } });
  });
}

export function listPendingAdminInvitations(ownerId: string) {
  return prisma.verificationToken.findMany({
    where: { purpose: purposeFor(ownerId), consumedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, email: true, expiresAt: true }, orderBy: { createdAt: "desc" },
  });
}

async function findInvitation(token: string) {
  const ownerId = process.env.ADMIN_OWNER_USER_ID;
  if (!ownerId) throw invalidInvite();
  const invite = await prisma.verificationToken.findUnique({
    where: { tokenHash: sha256(token) }, select: { id: true, email: true, expiresAt: true, consumedAt: true, purpose: true },
  });
  if (!invite || invite.purpose !== purposeFor(ownerId) || invite.consumedAt || invite.expiresAt <= new Date()) throw invalidInvite();
  const owner = await prisma.user.findFirst({ where: { id: ownerId, role: "ADMIN" }, select: { id: true } });
  if (!owner) throw invalidInvite();
  return invite;
}

export async function inspectAdminInvitation(token: string) {
  const invite = await findInvitation(token);
  const user = await prisma.user.findUnique({ where: { email: invite.email }, select: { role: true } });
  if (user?.role === "ADMIN") throw invalidInvite();
  return { email: invite.email, account: user ? "existing" as const : "new" as const };
}

export async function acceptAdminInvitation(input: AcceptInviteInput) {
  const invite = await findInvitation(input.token);
  const user = await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true, role: true, passwordHash: true, emailVerifiedAt: true } });
  if (user?.role === "ADMIN" || (input.account === "new" && user) || (input.account === "existing" && !user)) throw accountChanged();
  if (user && (!user.passwordHash || !await verifyPassword(input.password, user.passwordHash))) {
    throw new IdentityError("PASSWORD_REQUIRED", "Enter the current password for the invited account.", 403);
  }
  const newAccount = input.account === "new" ? { name: input.name, passwordHash: await hashPassword(input.password) } : null;
  const userId = await prisma.$transaction(async tx => {
    const now = new Date();
    const claimed = await tx.verificationToken.updateMany({ where: { id: invite.id, purpose: invite.purpose, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } });
    if (claimed.count !== 1) throw invalidInvite();
    let id: string;
    if (user) {
      const promoted = await tx.user.updateMany({
        where: { id: user.id, email: invite.email, role: "CUSTOMER", passwordHash: user.passwordHash },
        data: { role: "ADMIN", emailVerifiedAt: user.emailVerifiedAt ?? now },
      });
      if (promoted.count !== 1) throw accountChanged();
      id = user.id;
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.verificationToken.updateMany({ where: { email: invite.email, purpose: { in: ["PASSWORD_RESET", "EMAIL_VERIFICATION"] }, consumedAt: null }, data: { consumedAt: now } });
    } else if (newAccount) {
      const created = await tx.user.create({ data: { ...newAccount, email: invite.email, role: "ADMIN", emailVerifiedAt: now }, select: { id: true } });
      id = created.id;
    } else {
      throw accountChanged();
    }
    await tx.auditLog.create({ data: { actorId: id, action: "ADMIN_INVITATION_ACCEPTED", entityType: "AdminInvitation", entityId: invite.id } });
    return id;
  }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw accountChanged();
    throw error;
  });
  // Only a password-verified enrollment session; the ordinary MFA gate still applies.
  await createSession(userId, { limitedAdmin: true });
}
