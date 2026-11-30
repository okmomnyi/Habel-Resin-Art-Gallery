import { ZodError } from "zod";
import { IdentityError } from "./service";
import { RateLimitExceededError } from "@/lib/security/rate-limit";
import { RateLimitStoreUnavailableError } from "./rate-limit";
import { AuthorizationError } from "@/lib/security/authorization";
import { IntegrationNotConfiguredError } from "@/modules/payments/contracts";

export function jsonError(error: unknown): Response {
  if (error instanceof IntegrationNotConfiguredError) {
    console.error("Required integration unavailable:", error.message);
    return Response.json({ error: { code: error.code, message: "This service is not configured. Please contact the studio." } }, { status: 503 });
  }
  if (error instanceof ZodError) {
    return Response.json({ error: { code: "VALIDATION_ERROR", message: "Please check the submitted details", details: error.flatten().fieldErrors } }, { status: 400 });
  }
  if (error instanceof IdentityError) {
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  if (error instanceof AuthorizationError) {
    const status = error.code === "UNAUTHENTICATED" ? 401 : 403;
    return Response.json({ error: { code: error.code, message: error.message } }, { status });
  }
  if (error instanceof RateLimitExceededError) {
    return Response.json({ error: { code: error.code, message: "Too many requests. Try again shortly." } }, { status: 429, headers: { "Retry-After": String(error.retryAfterSeconds) } });
  }
  if (error instanceof RateLimitStoreUnavailableError) {
    return Response.json({ error: { code: error.code, message: "Security request controls are temporarily unavailable. Try again shortly." } }, { status: 503 });
  }
  if (error instanceof SyntaxError) {
    return Response.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } }, { status: 400 });
  }
  console.error("Identity request failed", error);
  return Response.json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } }, { status: 500 });
}

export async function readJson(request: Request): Promise<unknown> {
  return request.json();
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) throw new IdentityError("INVALID_ORIGIN", "Request origin could not be verified", 403);
  let allowed: string;
  try {
    allowed = new URL(process.env.APP_URL || "http://localhost:3000").origin;
  } catch {
    throw new IdentityError("APP_MISCONFIGURED", "Application origin is not configured", 500);
  }
  if (origin !== allowed) throw new IdentityError("INVALID_ORIGIN", "Request origin could not be verified", 403);
}
