import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { productCreateSchema } from "@/modules/admin/schemas";
import { createProduct, listAdminProducts } from "@/modules/admin/service";

export async function GET(request: Request) {
  try { await requireAdminActor(); const query = new URL(request.url).searchParams.get("q")?.slice(0, 100); return Response.json({ data: await listAdminProducts(query) }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
export async function POST(request: Request) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const body = await readAdminJson(request, (value) => productCreateSchema.parse(value)); const data = await createProduct(actor.userId, body); return Response.json({ data }, { status: 201 }); }
  catch (error) { return adminJsonError(error); }
}
