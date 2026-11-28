export type Actor = { userId: string; role: "CUSTOMER" | "ADMIN"; secondFactorVerified: boolean };

export class AuthorizationError extends Error {
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";
  constructor(code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(code === "UNAUTHENTICATED" ? "Authentication required" : "Insufficient privileges");
    this.code = code;
  }
}

export function requireCustomer(actor: Actor | null): Actor {
  if (!actor) throw new AuthorizationError("UNAUTHENTICATED");
  if (actor.role !== "CUSTOMER") throw new AuthorizationError("FORBIDDEN");
  return actor;
}

/** Admin operations fail closed until the server session proves second-factor completion. */
export function requireAdmin(actor: Actor | null): Actor {
  if (!actor) throw new AuthorizationError("UNAUTHENTICATED");
  if (actor.role !== "ADMIN" || !actor.secondFactorVerified) throw new AuthorizationError("FORBIDDEN");
  return actor;
}

export function requireOwner(actor: Actor | null, resourceOwnerId: string): Actor {
  if (!actor) throw new AuthorizationError("UNAUTHENTICATED");
  if (actor.role === "ADMIN") return requireAdmin(actor);
  const authenticated = requireCustomer(actor);
  if (authenticated.userId !== resourceOwnerId) throw new AuthorizationError("FORBIDDEN");
  return authenticated;
}
