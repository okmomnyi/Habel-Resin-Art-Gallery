import "server-only";

import { redirect } from "next/navigation";
import { AuthorizationError, requireAdmin, type Actor } from "@/lib/security/authorization";
import { getCurrentActor } from "@/modules/identity/service";

/** Resolves role and MFA freshness from the server session; request bodies are never trusted. */
export async function requireAdminActor(): Promise<Actor> {
  return requireAdmin(await getCurrentActor());
}

export async function requireAdminPageActor(): Promise<Actor> {
  const actor = await getCurrentActor();
  try { return requireAdmin(actor); }
  catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    redirect(actor?.role === "ADMIN" ? "/admin/mfa" : "/auth/login?next=%2Fadmin");
  }
}
