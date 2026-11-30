import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { ZodType } from "zod";
import { readBoundedBody } from "@/lib/read-bounded-body";
import { IdentityError } from "@/modules/identity/service";
import { detectImageMime } from "./r2";
import { customerObjectKey, deleteCustomerFile, writeCustomerFile } from "./customer-files";
import { MAX_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES, type PhotoKind } from "./customer-file-policy";

const tooLarge = () => new IdentityError("PHOTOS_TOO_LARGE", "Choose up to three images, no more than 4 MB combined.", 413);

export async function readSubmission<T>(request: Request, schema: ZodType<T>) {
  const type = request.headers.get("content-type") ?? "";
  const multipart = type.startsWith("multipart/form-data");
  const limit = 64 * 1024 + (multipart ? MAX_PHOTO_BYTES : 0);
  if (!request.body) throw new IdentityError("EMPTY_SUBMISSION", "The submission is empty.", 400);
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge();
  const bytes = await readBoundedBody(request.body, limit, tooLarge);
  if (!multipart) return { input: schema.parse(JSON.parse(bytes.toString("utf8"))), photos: [] as File[] };
  let form: FormData;
  try { form = await new Response(bytes, { headers: { "content-type": type } }).formData(); }
  catch { throw new IdentityError("INVALID_FORM", "The upload was incomplete. Choose your photos and try again.", 400); }
  const photos: File[] = [];
  for (const entry of form.getAll("photos")) {
    if (typeof entry === "string") throw new IdentityError("INVALID_PHOTO", "Choose an image file, not a link.", 400);
    if (entry.name || entry.size) photos.push(entry);
  }
  if (photos.length > MAX_PHOTOS || photos.reduce((n, file) => n + file.size, 0) > MAX_PHOTO_BYTES) throw tooLarge();
  form.delete("photos");
  return { input: schema.parse(Object.fromEntries(form)), photos };
}

type Attachment = { id: string; storageKey: string; fileUrl: string; fileType: string; fileSizeBytes: number };

export async function withPhotos<T>(kind: PhotoKind, photos: File[], save: (rows: Attachment[]) => Promise<T>) {
  const rows: Attachment[] = [];
  try {
    for (const photo of photos) {
      const input = new Uint8Array(await photo.arrayBuffer());
      if (!PHOTO_TYPES.includes(photo.type) || detectImageMime(input) !== photo.type) throw new IdentityError("INVALID_PHOTO", "Choose a valid JPG, PNG, WebP or AVIF image.", 400);
      let output: Buffer;
      try {
        output = await sharp(input, { limitInputPixels: 32_000_000, failOn: "warning" }).rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).flatten({ background: "white" }).jpeg({ quality: 84 }).toBuffer();
      } catch { throw new IdentityError("INVALID_PHOTO", "This photo could not be decoded. Use a valid image under 32 megapixels.", 400); }
      const id = randomUUID();
      try { await writeCustomerFile(id, output); }
      catch (error) {
        console.error("Private customer photo upload failed", error instanceof Error ? error.name : "unknown error");
        throw new IdentityError("PHOTO_STORAGE_UNAVAILABLE", "Photo storage is unavailable. Your request was not submitted. Try again or remove the photos.", 503);
      }
      rows.push({ id, storageKey: customerObjectKey(id), fileUrl: `/api/customer-files/${kind}/${id}`, fileType: "image/jpeg", fileSizeBytes: output.length });
    }
    return await save(rows);
  } catch (error) {
    const cleanup = await Promise.allSettled(rows.map(row => deleteCustomerFile(row.id)));
    cleanup.forEach((result, index) => { if (result.status === "rejected") console.error("Customer file cleanup required", rows[index].id); });
    throw error;
  }
}
