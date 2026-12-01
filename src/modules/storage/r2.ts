import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { IntegrationNotConfiguredError } from "../payments/contracts.ts";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MIME_TO_EXTENSION = { "image/avif": "avif", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
type ImageMimeType = keyof typeof MIME_TO_EXTENSION;

function config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) throw new IntegrationNotConfiguredError("Cloudflare R2 image storage");
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new IntegrationNotConfiguredError("Cloudflare R2 account ID");
  let publicUrl: URL;
  try { publicUrl = new URL(publicBaseUrl); } catch { throw new IntegrationNotConfiguredError("Cloudflare R2 public image domain"); }
  if (publicUrl.protocol !== "https:" || publicUrl.search || publicUrl.hash) throw new IntegrationNotConfiguredError("Cloudflare R2 public image domain");
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
}

function client() {
  const { accountId, accessKeyId, secretAccessKey } = config();
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export function customerObjectStore() {
  return { s3: client(), bucket: config().bucket };
}

export function imagePublicUrl(storageKey: string) {
  const { publicBaseUrl } = config();
  return `${publicBaseUrl}/${storageKey.split("/").map(encodeURIComponent).join("/")}`;
}

export function prepareProductImageUpload(productId: string, contentType: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId) || !Object.hasOwn(MIME_TO_EXTENSION, contentType)) throw new Error("IMAGE_UPLOAD_TYPE_INVALID");
  const extension = MIME_TO_EXTENSION[contentType as ImageMimeType];
  const storageKey = `products/${productId}/${randomBytes(16).toString("hex")}.${extension}`;
  config();
  return { storageKey, imageUrl: imagePublicUrl(storageKey), contentType, maxBytes: MAX_IMAGE_BYTES };
}

export async function uploadProductImage(productId: string, storageKey: string, contentType: string, bytes: Uint8Array) {
  if (!Object.hasOwn(MIME_TO_EXTENSION, contentType)) throw new Error("IMAGE_UPLOAD_TYPE_INVALID");
  validateProductImageObject(productId, storageKey, bytes.byteLength, contentType, bytes);
  let photo: Buffer;
  try {
    const format = contentType === "image/jpeg" ? "jpeg" : MIME_TO_EXTENSION[contentType as ImageMimeType];
    const pipeline = sharp(bytes, { limitInputPixels: 32_000_000, failOn: "warning" }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true });
    photo = await (format === "avif" ? pipeline.avif() : format === "webp" ? pipeline.webp() : format === "png" ? pipeline.png() : pipeline.jpeg()).toBuffer();
  } catch { throw new Error("IMAGE_UPLOAD_DECODE_FAILED"); }
  validateProductImageObject(productId, storageKey, photo.length, contentType, photo);
  const { bucket } = config();
  const s3 = client();
  try {
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: storageKey, Body: photo, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable", IfNoneMatch: "*" }));
  } finally { s3.destroy(); }
}

export function detectImageMime(bytes: Uint8Array): ImageMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  if (bytes.length >= 16 && new TextDecoder().decode(bytes.subarray(4, 8)) === "ftyp") {
    const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
    const limit = Math.min(boxSize, bytes.length);
    const brands = [bytes.subarray(8, 12)];
    for (let offset = 16; offset + 4 <= limit; offset += 4) brands.push(bytes.subarray(offset, offset + 4));
    if (brands.some((brand) => ["avif", "avis"].includes(new TextDecoder().decode(brand)))) return "image/avif";
  }
  return null;
}

export function validateProductImageObject(productId: string, storageKey: string, contentLength: number, contentType: string, bytes: Uint8Array) {
  const match = new RegExp(`^products/${productId}/([a-f0-9]{32})\\.(avif|jpg|png|webp)$`).exec(storageKey);
  if (!match) throw new Error("IMAGE_UPLOAD_KEY_INVALID");
  const expectedType = match[2] === "jpg" ? "image/jpeg" : `image/${match[2]}`;
  if (!contentLength || contentLength > MAX_IMAGE_BYTES || contentType !== expectedType) throw new Error("IMAGE_UPLOAD_RESPONSE_INVALID");
  if (bytes.length !== contentLength || detectImageMime(bytes) !== expectedType) throw new Error("IMAGE_UPLOAD_CONTENT_INVALID");
}

export async function verifyProductImageUpload(productId: string, storageKey: string) {
  if (!/^[\da-f-]{36}$/i.test(productId) || !new RegExp(`^products/${productId}/[a-f0-9]{32}\\.(avif|jpg|png|webp)$`).test(storageKey)) throw new Error("IMAGE_UPLOAD_KEY_INVALID");
  const { bucket } = config();
  const s3 = client();
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: storageKey }));
    if (!head.ContentLength || head.ContentLength > MAX_IMAGE_BYTES || !head.ContentType) throw new Error("IMAGE_UPLOAD_CONTENT_INVALID");
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: storageKey, IfMatch: head.ETag }));
    const bytes = await object.Body?.transformToByteArray();
    if (!bytes) throw new Error("IMAGE_UPLOAD_CONTENT_INVALID");
    validateProductImageObject(productId, storageKey, head.ContentLength, head.ContentType, bytes);
    return imagePublicUrl(storageKey);
  } finally { s3.destroy(); }
}

export async function deleteR2Image(storageKey: string) {
  if (!/^products\/[a-f0-9-]{36}\/[a-f0-9]{32}\.(avif|jpg|png|webp)$/.test(storageKey)) throw new Error("IMAGE_STORAGE_KEY_INVALID");
  const { bucket } = config();
  const s3 = client();
  try { await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey })); }
  finally { s3.destroy(); }
}
