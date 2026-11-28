import { OrderStatus } from "@/generated/prisma";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { orderStatusSchema } from "@/modules/admin/schemas";
import { getAdminOrder, updateAdminOrderStatus } from "@/modules/admin/service";

type Context = { params: Promise<{ orderId: string }> };
export async function GET(_request: Request, context: Context) {
  try { await requireAdminActor(); const { orderId } = await context.params; const data = await getAdminOrder(orderId); if (!data) return Response.json({ error: { code: "NOT_FOUND", message: "Order not found" } }, { status: 404 }); return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
export async function PATCH(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { orderId } = await context.params; const body = await readAdminJson(request, (value) => orderStatusSchema.parse(value)); const data = await updateAdminOrderStatus(actor.userId, orderId, body.status as OrderStatus, body.note); return Response.json({ data }); }
  catch (error) { return adminJsonError(error); }
}
