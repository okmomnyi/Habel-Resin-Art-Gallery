import { Prisma } from "@/generated/prisma";
import { ZodError } from "zod";
import { AuthorizationError } from "@/lib/security/authorization";
import { IntegrationNotConfiguredError } from "@/modules/payments/contracts";
import { UnpayableTotalError } from "@/modules/checkout/pricing";

export class AdminError extends Error {
  constructor(readonly code: string, message: string, readonly status: number = 400) { super(message); this.name = "AdminError"; }
}

export function adminJsonError(error: unknown): Response {
  if (error instanceof UnpayableTotalError) return Response.json({ error: { code: error.code, message: error.message } }, { status: 400 });
  if (error instanceof ZodError) return Response.json({ error: { code: "VALIDATION_ERROR", message: "Please check the submitted details", details: error.flatten().fieldErrors } }, { status: 400 });
  if (error instanceof AuthorizationError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.code === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof IntegrationNotConfiguredError) return Response.json({ error: { code: error.code, message: "This service is not configured." } }, { status: 503 });
  if (error instanceof AdminError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return Response.json({ error: { code: "DUPLICATE_VALUE", message: "A record with that value already exists" } }, { status: 409 });
    if (error.code === "P2025") return Response.json({ error: { code: "NOT_FOUND", message: "The requested record was not found" } }, { status: 404 });
    if (error.code === "P2034") return Response.json({ error: { code: "CONFLICT", message: "The record changed during this operation. Please retry." } }, { status: 409 });
  }
  if (error instanceof Error && error.message === "UPLOAD_STORAGE_REQUIRED") return Response.json({ error: { code: "UPLOAD_STORAGE_REQUIRED", message: "Private image storage is not configured, so this file cannot be accepted." } }, { status: 503 });
  if (error instanceof Error && error.message === "PRIVACY_RESOLUTION_REQUIRED") return Response.json({ error: { code: error.message, message: "Record the action taken before completing this request." } }, { status: 400 });
  if (error instanceof Error && /PRIVACY_REQUEST_CLOSED|PRIVACY_STATUS_INVALID/.test(error.message)) return Response.json({ error: { code: error.message, message: "This privacy request cannot move to that status." } }, { status: 409 });
  if (error instanceof Error && error.message === "PRODUCT_IMAGE_LIMIT_REACHED") return Response.json({ error: { code: error.message, message: "A product can have up to 12 images." } }, { status: 409 });
  if (error instanceof Error && error.message === "PRODUCT_IMAGE_LINK_INVALID") return Response.json({ error: { code: error.message, message: "Use a public HTTPS JPG, PNG, WebP or AVIF link from an approved artwork host, without a query string. Otherwise upload the file." } }, { status: 400 });
  if (error instanceof Error && error.message === "REFUND_EXCEEDS_PAID_AMOUNT") return Response.json({ error: { code: error.message, message: "The refund exceeds the remaining amount paid. Check the ledger before recording another transfer." } }, { status: 409 });
  if (error instanceof Error && ["REFUND_ALREADY_RECORDED", "REFUND_REFERENCE_USED"].includes(error.message)) return Response.json({ error: { code: error.message, message: "A refund has already been recorded for this case or transaction reference. Check the existing ledger entry." } }, { status: 409 });
  if (error instanceof Error && /IMAGE_UPLOAD_/.test(error.message)) return Response.json({ error: { code: error.message, message: "The uploaded image could not be verified. Please upload it again." } }, { status: 400 });
  if (error instanceof SyntaxError) return Response.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } }, { status: 400 });
  if (error instanceof Error && /NOT_FOUND/.test(error.message)) return Response.json({ error: { code: "NOT_FOUND", message: "The requested record was not found" } }, { status: 404 });
  if (error instanceof Error && /(CONFLICT|INSUFFICIENT_STOCK|Invalid .*transition|INVALID_.*TRANSITION|WOULD_VIOLATE|NOT_PAYABLE|CLOSED|UNAVAILABLE|REQUIRES_REFUND|ONLY_VERIFIED_PAYMENT|REFUND_|MANUAL_REFUND|SUCCEEDED_PAYMENT|RETURN_REQUIRES|PRODUCT_INVENTORY_MODEL_LOCKED|COMPARE_PRICE|EXPIRY_MUST)/.test(error.message)) return Response.json({ error: { code: "CONFLICT", message: "This action cannot be completed in the record’s current state. Refresh the page and review it before trying again." } }, { status: 409 });
  console.error("Admin request failed", error);
  return Response.json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } }, { status: 500 });
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) throw new AdminError("INVALID_ORIGIN", "Request origin could not be verified", 403);
  const expected = new URL(process.env.APP_URL || "http://localhost:3000").origin;
  if (expected !== origin) throw new AdminError("INVALID_ORIGIN", "Request origin could not be verified", 403);
}

export async function readAdminJson<T>(request: Request, parse: (input: unknown) => T): Promise<T> {
  return parse(await request.json());
}
