import "server-only";

import { requireAdmin, type Actor } from "@/lib/security/authorization";
import { getCurrentActor } from "@/modules/identity/service";

/** Resolves role and MFA freshness from the server session; request bodies are never trusted. */
export async function requireAdminActor(): Promise<Actor> {
  return requireAdmin(await getCurrentActor());
}
