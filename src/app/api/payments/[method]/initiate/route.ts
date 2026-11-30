import { z } from "zod";
import { requireVerifiedCustomer, IdentityError } from "@/modules/identity/service";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { getPaymentProvider } from "@/modules/payments/providers";
import { IntegrationNotConfiguredError } from "@/modules/payments/contracts";
import { initiatePayment } from "@/modules/payments/service";
import { prisma } from "@/lib/db";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

const schema = z.object({ orderId: z.string().uuid(), idempotencyKey: z.string().min(16).max(200) }).strict();

export async function POST(request: Request, context: { params: Promise<{ method: string }> }) {
  try {
    assertSameOrigin(request);
    const actor = await requireVerifiedCustomer();
    await rateLimitIdentity(`payment-init:${actor.userId}:${requestClientKey(request)}`, { limit: 8, windowMs: 60 * 60 * 1000 });
    const { method } = await context.params;
    if (method !== "mpesa") throw new IdentityError("PAYMENT_METHOD_UNAVAILABLE", "Choose M-Pesa checkout.", 404);
    const input = schema.parse(await readJson(request));
    const result = await initiatePayment(prisma, getPaymentProvider(method), {
      orderId: input.orderId, idempotencyKey: input.idempotencyKey, userId: actor.userId,
      method: "MPESA",
    });
    return Response.json({ data: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return Response.json({ error: { code: "ORDER_NOT_FOUND", message: "Order not found." } }, { status: 404 });
    if (error instanceof Error && error.message === "IDEMPOTENCY_KEY_REUSED") return Response.json({ error: { code: error.message, message: "This payment request belongs to a different order." } }, { status: 409 });
    if (error instanceof Error && error.message === "MPESA_REQUEST_OUTCOME_UNKNOWN") return Response.json({ error: { code: error.message, message: "Safaricom did not confirm whether the prompt was sent. Do not pay again. Contact the studio with your order number." } }, { status: 503 });
    if (error instanceof Error && error.message === "PAYMENT_RECONCILIATION_REQUIRED") return Response.json({ error: { code: error.message, message: "This payment is under review. Do not pay again. Contact the studio with your order number." } }, { status: 409 });
    if (error instanceof Error && ["MPESA_REQUEST_FAILED", "MPESA_AUTHENTICATION_FAILED", "MPESA_INITIATION_REJECTED"].includes(error.message)) return Response.json({ error: { code: error.message, message: "Safaricom could not start the payment. Contact the studio if the problem persists." } }, { status: 502 });
    if (error instanceof Error && ["CHECKOUT_EXPIRED", "ORDER_NOT_PAYABLE", "PAYMENT_ATTEMPT_NOT_PENDING"].includes(error.message)) return Response.json({ error: { code: error.message, message: "This checkout is no longer payable. Check the order status before starting a new checkout." } }, { status: 409 });
    if (error instanceof IntegrationNotConfiguredError) return Response.json({ error: { code: error.code, message: "This payment method is not configured." } }, { status: 503 });
    if (error instanceof Error && error.message === "MPESA_AMOUNT_MUST_BE_WHOLE_KES") return Response.json({ error: { code: "MPESA_AMOUNT_MUST_BE_WHOLE_KES", message: "M-Pesa requires a whole-shilling total. Please contact the studio for help with this order." } }, { status: 400 });
    if (error instanceof Error && error.message === "MPESA_PHONE_INVALID") return Response.json({ error: { code: "MPESA_PHONE_INVALID", message: "Update the phone number on your delivery address to a valid Kenyan mobile number." } }, { status: 400 });
    return jsonError(error);
  }
}
