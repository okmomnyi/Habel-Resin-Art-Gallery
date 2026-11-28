import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { quoteCreateSchema } from "@/modules/admin/schemas";
import { issueQuotation } from "@/modules/admin/service";

type Context = { params: Promise<{ requestId: string }> };
export async function POST(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { requestId } = await context.params; const body = await readAdminJson(request, (value) => quoteCreateSchema.parse(value)); const data = await issueQuotation(actor.userId, requestId, { ...body, expiresAt: new Date(body.expiresAt) }); return Response.json({ data }, { status: 201 }); }
  catch (error) { return adminJsonError(error); }
}
