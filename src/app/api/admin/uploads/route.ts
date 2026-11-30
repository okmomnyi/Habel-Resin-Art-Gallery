import { z } from "zod";
import { prisma } from "@/lib/db";
import { readBoundedBody } from "@/lib/read-bounded-body";
import { AdminError, adminJsonError, assertSameOrigin } from "@/modules/admin/http";
import { requireAdminActor } from "@/modules/admin/auth";
import { uploadProductImage } from "@/modules/storage/r2";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const imageType = z.enum(["image/avif", "image/jpeg", "image/png", "image/webp"]);

async function readImageBody(request: Request) {
  if (!request.body) throw new AdminError("IMAGE_UPLOAD_EMPTY", "Choose an image file first.", 400);
  return readBoundedBody(request.body, MAX_IMAGE_BYTES, () => new AdminError("IMAGE_UPLOAD_TOO_LARGE", "Choose an image up to 8 MB.", 413));
}

export async function POST(request: Request) {
  try {
    await requireAdminActor();
    assertSameOrigin(request);
    const url = new URL(request.url);
    const productId = z.string().uuid().parse(url.searchParams.get("productId"));
    const storageKey = z.string().min(40).max(200).parse(url.searchParams.get("storageKey"));
    const contentType = imageType.parse(request.headers.get("content-type"));
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_IMAGE_BYTES) throw new AdminError("IMAGE_UPLOAD_TOO_LARGE", "Choose an image up to 8 MB.", 413);

    const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
    if (!product) return Response.json({ error: { code: "NOT_FOUND", message: "Product not found." } }, { status: 404 });

    const bytes = await readImageBody(request);
    await uploadProductImage(productId, storageKey, contentType, bytes);
    return Response.json({ data: { storageKey, uploaded: true } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
