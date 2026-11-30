import { requireVerifiedCustomer } from "@/modules/identity/service";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { readSubmission } from "@/modules/storage/customer-submission";
import { customRequestCreateSchema } from "@/modules/admin/schemas";
import { createCustomRequest } from "@/modules/admin/service";

export async function POST(request: Request) {
  try {
    const actor = await requireVerifiedCustomer(); assertSameOrigin(request);
    await rateLimitIdentity(`custom-request:${actor.userId}:${requestClientKey(request)}`, { limit: 5, windowMs: 60 * 60_000 });
    const { input, photos } = await readSubmission(request, customRequestCreateSchema);
    const data = await createCustomRequest(actor.userId, input, photos);
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "BUDGET_RANGE_INVALID") return Response.json({ error: { code: error.message, message: "The maximum budget must be at least the minimum budget." } }, { status: 400 });
    return jsonError(error);
  }
}
