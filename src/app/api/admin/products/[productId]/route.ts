import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { productPatchSchema } from "@/modules/admin/schemas";
import { archiveProduct, updateProduct } from "@/modules/admin/service";
import { formatKes, parseKes } from "@/modules/orders/money";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma";

type Context = { params: Promise<{ productId: string }> };
export async function GET(_request: Request, context: Context) {
  try { await requireAdminActor(); const { productId } = await context.params; const data = await prisma.product.findUnique({ where: { id: productId }, include: { category: true, images: { orderBy: { displayOrder: "asc" } }, inventory: true, variants: { include: { inventory: true } } } }); if (!data) return Response.json({ error: { code: "NOT_FOUND", message: "Product not found" } }, { status: 404 }); return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor(); assertSameOrigin(request); const { productId } = await context.params;
    const body = await readAdminJson(request, (value) => productPatchSchema.parse(value));
    const data: Prisma.ProductUpdateInput = { ...body };
    if (body.price !== undefined) data.price = formatKes(parseKes(body.price));
    if (body.compareAtPrice !== undefined) data.compareAtPrice = body.compareAtPrice === null ? null : formatKes(parseKes(body.compareAtPrice));
    return Response.json({ data: await updateProduct(actor.userId, productId, data) });
  } catch (error) { return adminJsonError(error); }
}
export async function DELETE(request: Request, context: Context) {
  try { const actor = await requireAdminActor(); assertSameOrigin(request); const { productId } = await context.params; return Response.json({ data: await archiveProduct(actor.userId, productId) }); }
  catch (error) { return adminJsonError(error); }
}
