import { Prisma } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { deleteR2Image, verifyProductImageUpload } from "@/modules/storage/r2";

const imageSchema = z.object({ storageKey: z.string().min(40).max(200), altText: z.string().trim().min(5).max(180), isPrimary: z.boolean().default(false) }).strict();
const deleteSchema = z.object({ imageId: z.string().uuid() }).strict();
type Context = { params: Promise<{ productId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    await requireAdminActor();
    const { productId } = await context.params;
    const images = await prisma.productImage.findMany({ where: { productId }, orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }] });
    return Response.json({ data: images }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { productId } = await context.params;
    const input = await readAdminJson(request, (value) => imageSchema.parse(value));
    const imageUrl = await verifyProductImageUpload(productId, input.storageKey);
    const image = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { id: true, deletedAt: true } });
      if (product.deletedAt) throw new Error("PRODUCT_ARCHIVED");
      const count = await tx.productImage.count({ where: { productId } });
      if (count >= 12) throw new Error("PRODUCT_IMAGE_LIMIT_REACHED");
      if (input.isPrimary || count === 0) await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
      const created = await tx.productImage.create({ data: { productId, imageUrl, storageKey: input.storageKey, altText: input.altText, displayOrder: count, isPrimary: input.isPrimary || count === 0 } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "PRODUCT_IMAGE_ADDED", entityType: "ProductImage", entityId: created.id, afterData: { productId, storageKey: input.storageKey, isPrimary: created.isPrimary } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return Response.json({ data: image }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { productId } = await context.params;
    const { imageId } = await readAdminJson(request, (value) => deleteSchema.parse(value));
    const image = await prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) return Response.json({ error: { code: "NOT_FOUND", message: "Image not found." } }, { status: 404 });
    if (image.storageKey) await deleteR2Image(image.storageKey);
    await prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: image.id } });
      const nextPrimary = await tx.productImage.findFirst({ where: { productId }, orderBy: { displayOrder: "asc" } });
      if (nextPrimary) await tx.productImage.update({ where: { id: nextPrimary.id }, data: { isPrimary: true } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "PRODUCT_IMAGE_REMOVED", entityType: "ProductImage", entityId: image.id, beforeData: { productId, storageKey: image.storageKey ?? "legacy" } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return Response.json({ data: { removed: true } });
  } catch (error) { return adminJsonError(error); }
}
