import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3ServiceException } from "@aws-sdk/client-s3";
import { customerObjectStore } from "./r2.ts";
import { IntegrationNotConfiguredError } from "../payments/contracts.ts";

export function customerObjectKey(id: string) {
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) throw new Error("Invalid customer object identifier");
  return `customer/v1/${id}.bin`;
}

function encryptionKey() {
  const key = process.env.R2_CUSTOMER_ENCRYPTION_KEY ?? "";
  if (!/^[\w-]{43}$/.test(key) || Buffer.from(key, "base64url").length !== 32) throw new IntegrationNotConfiguredError("Encrypted customer storage");
  return Buffer.from(key, "base64url");
}

export function sealCustomerFile(key: string, bytes: Uint8Array) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(key));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function openCustomerFile(key: string, bytes: Uint8Array) {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(key));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
}

export async function readCustomerFile(id: string): Promise<Buffer | null> {
  const key = customerObjectKey(id);
  const { s3, bucket } = customerObjectStore();
  try {
    const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(8000) });
    if (!result.Body) throw new Error("Customer file body missing");
    return openCustomerFile(key, await result.Body.transformToByteArray());
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) return null;
    throw error;
  } finally { s3.destroy(); }
}

export async function writeCustomerFile(id: string, bytes: Uint8Array) {
  const key = customerObjectKey(id);
  const ciphertext = sealCustomerFile(key, bytes);
  const { s3, bucket } = customerObjectStore();
  try {
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: ciphertext, ContentType: "application/octet-stream", CacheControl: "private, no-store", IfNoneMatch: "*" }), { abortSignal: AbortSignal.timeout(8000) });
  } finally { s3.destroy(); }
}

export async function deleteCustomerFile(id: string) {
  const { s3, bucket } = customerObjectStore();
  try { await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: customerObjectKey(id) }), { abortSignal: AbortSignal.timeout(8000) }); }
  finally { s3.destroy(); }
}
