import { Prisma } from "@/generated/prisma";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "@/modules/admin/auth";
import { AdminError, adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { deleteR2Image, verifyProductImageUpload } from "@/modules/storage/r2";
import { hostedProductImage } from "@/modules/catalog/image-link";

const fields = { altText: z.string().trim().min(5).max(180), isPrimary: z.boolean().default(false) };
const imageSchema = z.union([
  z.object({ storageKey: z.string().min(40).max(200), ...fields }).strict(),
  z.object({ imageUrl: z.string().url().max(2048), ...fields }).strict(),
]);
const deleteSchema = z.object({ imageId: z.string().uuid() }).strict();
type Context = { params: Promise<{ productId: string }> };

async function changeGallery<T>(productId: string, change: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE id = ${productId}::uuid AND deleted_at IS NULL FOR UPDATE`;
    if (!rows.length) throw new AdminError("NOT_FOUND", "This artwork is missing or archived.", 404);
    return change(tx);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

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
    const productId = z.string().uuid().parse((await context.params).productId);
    const input = await readAdminJson(request, (value) => imageSchema.parse(value));
    const storageKey = "storageKey" in input ? input.storageKey : null;
    const imageUrl = "imageUrl" in input ? hostedProductImage(input.imageUrl) : await verifyProductImageUpload(productId, input.storageKey);
    const image = await changeGallery(productId, async (tx) => {
      const existing = await tx.productImage.findFirst({ where: { productId, imageUrl } });
      if (existing) return existing;
      const count = await tx.productImage.count({ where: { productId } });
      if (count >= 12) throw new Error("PRODUCT_IMAGE_LIMIT_REACHED");
      const last = await tx.productImage.aggregate({ where: { productId }, _max: { displayOrder: true } });
      if (input.isPrimary) await tx.productImage.updateMany({ where: { productId, isPrimary: true }, data: { isPrimary: false } });
      const created = await tx.productImage.create({ data: { productId, imageUrl, storageKey, altText: input.altText, displayOrder: (last._max.displayOrder ?? -1) + 1, isPrimary: input.isPrimary || count === 0 } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "PRODUCT_IMAGE_ADDED", entityType: "ProductImage", entityId: created.id, afterData: { productId, storageKey, isPrimary: created.isPrimary } } });
      return created;
    });
    return Response.json({ data: image }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const productId = z.string().uuid().parse((await context.params).productId);
    const { imageId } = await readAdminJson(request, value => deleteSchema.parse(value));
    await changeGallery(productId, async tx => {
      await tx.productImage.findFirstOrThrow({ where: { id: imageId, productId } });
      await tx.productImage.updateMany({ where: { productId, isPrimary: true }, data: { isPrimary: false } });
      await tx.productImage.update({ where: { id: imageId }, data: { isPrimary: true } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "PRODUCT_COVER_CHANGED", entityType: "ProductImage", entityId: imageId, afterData: { productId } } });
    });
    return Response.json({ data: { imageId } });
  } catch (error) { return adminJsonError(error); }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const productId = z.string().uuid().parse((await context.params).productId);
    const { imageId } = await readAdminJson(request, (value) => deleteSchema.parse(value));
    const removed = await changeGallery(productId, async tx => {
      const image = await tx.productImage.findFirstOrThrow({ where: { id: imageId, productId } });
      await tx.productImage.delete({ where: { id: image.id } });
      if (image.isPrimary) {
        const next = await tx.productImage.findFirst({ where: { productId }, orderBy: [{ displayOrder: "asc" }, { id: "asc" }] });
        if (next) await tx.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
      }
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "PRODUCT_IMAGE_REMOVED", entityType: "ProductImage", entityId: image.id, beforeData: { productId, storageKey: image.storageKey ?? "legacy" } } });
      return image;
    });
    if (removed.storageKey) {
      try { await deleteR2Image(removed.storageKey); }
      catch {
        console.error("Product photo removed from gallery; storage cleanup required", removed.id);
        return Response.json({ data: { removed: true }, message: "Removed from the gallery. The storage copy needs operator cleanup." });
      }
    }
    return Response.json({ data: { removed: true } });
  } catch (error) { return adminJsonError(error); }
}
