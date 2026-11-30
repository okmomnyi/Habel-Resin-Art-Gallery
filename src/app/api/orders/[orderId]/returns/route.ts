import { requireVerifiedCustomer } from "@/modules/identity/service";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { readSubmission } from "@/modules/storage/customer-submission";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { returnRequestCreateSchema } from "@/modules/admin/schemas";
import { createCustomerReturn } from "@/modules/admin/service";

type Context = { params: Promise<{ orderId: string }> };
export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireVerifiedCustomer(); assertSameOrigin(request); await rateLimitIdentity(`return:${actor.userId}:${requestClientKey(request)}`, { limit: 5, windowMs: 60 * 60_000 });
    const { orderId } = await context.params; const { input: body, photos } = await readSubmission(request, returnRequestCreateSchema);
    if (body.orderId !== orderId) return Response.json({ error: { code: "ORDER_MISMATCH", message: "Order reference does not match" } }, { status: 400 });
    const data = await createCustomerReturn(actor.userId, body, photos);
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return Response.json({ error: { code: error.message, message: "Order not found." } }, { status: 404 });
    if (error instanceof Error && error.message === "RETURN_REQUIRES_DELIVERED_ORDER") return Response.json({ error: { code: error.message, message: "A delivery issue can be reported after the order is delivered." } }, { status: 409 });
    return jsonError(error);
  }
}
