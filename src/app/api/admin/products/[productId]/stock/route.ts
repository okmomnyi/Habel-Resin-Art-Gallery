import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { stockAdjustmentSchema } from "@/modules/admin/schemas";
import { adjustProductStock } from "@/modules/admin/service";

type Context = { params: Promise<{ productId: string }> };
export async function POST(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { productId } = await context.params; const body = await readAdminJson(request, (value) => stockAdjustmentSchema.parse(value)); const data = await adjustProductStock(actor.userId, productId, body); return Response.json({ data }); }
  catch (error) { return adminJsonError(error); }
}
