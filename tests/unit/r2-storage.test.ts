import assert from "node:assert/strict";
import test from "node:test";
import { prepareProductImageUpload, detectImageMime, validateProductImageObject } from "../../src/modules/storage/r2.ts";
import { randomBytes, randomUUID } from "node:crypto";
import { customerObjectKey, openCustomerFile, sealCustomerFile } from "../../src/modules/storage/customer-files.ts";
import { hostedProductImage } from "../../src/modules/catalog/image-link.ts";

test("private bucket objects require the right key, object identity, and unmodified ciphertext", () => {
  const previous = process.env.R2_CUSTOMER_ENCRYPTION_KEY;
  const key = customerObjectKey(randomUUID()), original = Buffer.from("private sample bytes");
  try {
    delete process.env.R2_CUSTOMER_ENCRYPTION_KEY;
    assert.throws(() => sealCustomerFile(key, original));
    process.env.R2_CUSTOMER_ENCRYPTION_KEY = randomBytes(32).toString("base64url");
    const sealed = sealCustomerFile(key, original);
    assert.deepEqual(openCustomerFile(key, sealed), original);
    assert(!sealed.includes(original));
    assert.throws(() => openCustomerFile(customerObjectKey(randomUUID()), sealed));
    sealed[sealed.length - 1] ^= 1;
    assert.throws(() => openCustomerFile(key, sealed));
  } finally {
    if (previous === undefined) delete process.env.R2_CUSTOMER_ENCRYPTION_KEY; else process.env.R2_CUSTOMER_ENCRYPTION_KEY = previous;
  }
});

const keys = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_BASE_URL"] as const;
const old = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
test.before(() => {
  process.env.R2_ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
  process.env.R2_ACCESS_KEY_ID = "test-access-key";
  process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
  process.env.R2_BUCKET_NAME = "atelier-test";
  process.env.R2_PUBLIC_BASE_URL = "https://images.example.test";
});
test.after(() => { for (const key of keys) { const value = old[key]; if (value === undefined) delete process.env[key]; else process.env[key] = value; } });

test("R2 upload preparation is product scoped and uses a custom public image domain", async () => {
  const productId = "d266969f-c812-42d0-bcad-c232a08cc603";
  const result = prepareProductImageUpload(productId, "image/webp");
  assert.match(result.storageKey, new RegExp(`^products/${productId}/[a-f0-9]{32}\\.webp$`));
  assert.equal(result.imageUrl, `https://images.example.test/${result.storageKey}`);
  assert.equal(result.contentType, "image/webp");
  assert.equal(result.maxBytes, 8 * 1024 * 1024);
  assert.equal("uploadUrl" in result, false);
});

test("product image verifier checks actual image bytes, declared type, size and product key", () => {
  const id = "d266969f-c812-42d0-bcad-c232a08cc603";
  const key = `products/${id}/1234567890abcdef1234567890abcdef.png`;
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(detectImageMime(png), "image/png");
  assert.equal(detectImageMime(Uint8Array.from([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0, 0x61, 0x76, 0x69, 0x66])), "image/avif");
  assert.equal(validateProductImageObject(id, key, png.length, "image/png", png), undefined);
  assert.throws(() => validateProductImageObject(id, key, png.length, "image/jpeg", png), /IMAGE_UPLOAD_RESPONSE_INVALID/);
  assert.throws(() => validateProductImageObject("12ab969f-c812-42d0-bcad-c232a08cc603", key, png.length, "image/png", png), /IMAGE_UPLOAD_KEY_INVALID/);
  assert.throws(() => validateProductImageObject(id, key, 9 * 1024 * 1024, "image/png", png), /IMAGE_UPLOAD_RESPONSE_INVALID/);
  assert.throws(() => validateProductImageObject(id, key, png.length, "image/png", new Uint8Array([1, 2, 3])), /IMAGE_UPLOAD_CONTENT_INVALID/);
});

test("R2 upload preparation rejects unsupported image types", async () => {
  assert.throws(() => prepareProductImageUpload("d266969f-c812-42d0-bcad-c232a08cc603", "image/svg+xml"), /IMAGE_UPLOAD_TYPE_INVALID/);
});

test("linked gallery photos use an approved public image location, not private or app-managed objects", () => {
  const base = "https://images.example.test";
  assert.equal(hostedProductImage(`${base}/catalog/flower.jpg`), `${base}/catalog/flower.jpg`);
  for (const path of ["/customer/v1/photo.png", "/products/another-photo.jpg", "/site/badge.svg", "/catalog/flower.jpg?token=private"]) {
    assert.throws(() => hostedProductImage(base + path), /PRODUCT_IMAGE_LINK_INVALID/);
  }
  assert.throws(() => hostedProductImage("https://unapproved.example.invalid/piece.png"), /PRODUCT_IMAGE_LINK_INVALID/);
});
