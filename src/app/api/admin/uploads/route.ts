import { z } from "zod";
import { prisma } from "@/lib/db";
import { AdminError, adminJsonError, assertSameOrigin } from "@/modules/admin/http";
import { requireAdminActor } from "@/modules/admin/auth";
import { uploadProductImage } from "@/modules/storage/r2";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const imageType = z.enum(["image/avif", "image/jpeg", "image/png", "image/webp"]);

async function readImageBody(request: Request) {
  if (!request.body) throw new AdminError("IMAGE_UPLOAD_EMPTY", "Choose an image file first.", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new AdminError("IMAGE_UPLOAD_TOO_LARGE", "Choose an image up to 8 MB.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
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
