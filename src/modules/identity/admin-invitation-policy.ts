import { z } from "zod";
import type { Actor } from "@/lib/security/authorization";

export function isStudioOwner(actor: Actor | null, ownerId = process.env.ADMIN_OWNER_USER_ID): boolean {
  return Boolean(actor?.role === "ADMIN" && actor.secondFactorVerified && ownerId && actor.userId === ownerId);
}

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const inspectInviteSchema = z.object({ token }).strict();
export const sendInviteSchema = z.object({ email: z.string().trim().email().max(254).toLowerCase() }).strict();
export const revokeInviteSchema = z.object({ id: z.string().uuid() }).strict();
export const acceptInviteSchema = z.discriminatedUnion("account", [
  z.object({ token, account: z.literal("existing"), password: z.string().min(1).max(128) }).strict(),
  z.object({ token, account: z.literal("new"), name: z.string().trim().min(2).max(100), password: z.string().min(16).max(128), confirmPassword: z.string().max(128) }).strict(),
]).refine(input => input.account !== "new" || input.password === input.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
