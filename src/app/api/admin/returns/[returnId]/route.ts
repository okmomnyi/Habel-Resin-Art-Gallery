import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { returnResolutionSchema } from "@/modules/admin/schemas";
import { resolveAdminReturn } from "@/modules/admin/service";

type Context = { params: Promise<{ returnId: string }> };
export async function PATCH(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { returnId } = await context.params; const body = await readAdminJson(request, (value) => returnResolutionSchema.parse(value)); const data = await resolveAdminReturn(actor.userId, returnId, body); return Response.json({ data }); }
  catch (error) { return adminJsonError(error); }
}
