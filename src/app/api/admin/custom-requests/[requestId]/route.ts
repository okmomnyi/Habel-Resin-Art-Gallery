import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { customRequestStatusSchema } from "@/modules/admin/schemas";
import { setCustomRequestStatus } from "@/modules/admin/service";

type Context = { params: Promise<{ requestId: string }> };
export async function PATCH(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { requestId } = await context.params; const body = await readAdminJson(request, (value) => customRequestStatusSchema.parse(value)); const result = await setCustomRequestStatus(actor.userId, requestId, body.status, body.note); return Response.json({ data: result.updated }); }
  catch (error) { return adminJsonError(error); }
}
