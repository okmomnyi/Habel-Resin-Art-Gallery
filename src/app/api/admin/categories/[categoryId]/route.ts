import { Prisma } from "@/generated/prisma";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { categoryPatchSchema } from "@/modules/admin/schemas";
import { updateCategory } from "@/modules/admin/service";

type Context = { params: Promise<{ categoryId: string }> };
export async function PATCH(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { categoryId } = await context.params; const body = await readAdminJson(request, (value) => categoryPatchSchema.parse(value)); return Response.json({ data: await updateCategory(actor.userId, categoryId, body as Prisma.CategoryUpdateInput) }); }
  catch (error) { return adminJsonError(error); }
}
export async function DELETE(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { categoryId } = await context.params; return Response.json({ data: await updateCategory(actor.userId, categoryId, { isActive: false }) }); }
  catch (error) { return adminJsonError(error); }
}
