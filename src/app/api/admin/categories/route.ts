import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { categoryCreateSchema } from "@/modules/admin/schemas";
import { createCategory, listAdminCategories } from "@/modules/admin/service";

export async function GET() {
  try { await requireAdminActor(); return Response.json({ data: await listAdminCategories() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
export async function POST(request: Request) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const body = await readAdminJson(request, (value) => categoryCreateSchema.parse(value)); return Response.json({ data: await createCategory(actor.userId, body) }, { status: 201 }); }
  catch (error) { return adminJsonError(error); }
}
