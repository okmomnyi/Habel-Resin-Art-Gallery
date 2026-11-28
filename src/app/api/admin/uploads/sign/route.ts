import { z } from "zod";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { createProductImageUploadSignature } from "@/modules/storage/r2";
import { prisma } from "@/lib/db";

const schema = z.object({ productId: z.string().uuid(), contentType: z.enum(["image/avif", "image/jpeg", "image/png", "image/webp"]) }).strict();

export async function POST(request: Request) {
  try {
    await requireAdminActor();
    assertSameOrigin(request);
    const { productId, contentType } = await readAdminJson(request, (value) => schema.parse(value));
    const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
    if (!product) return Response.json({ error: { code: "NOT_FOUND", message: "Product not found." } }, { status: 404 });
    return Response.json({ data: await createProductImageUploadSignature(productId, contentType) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
