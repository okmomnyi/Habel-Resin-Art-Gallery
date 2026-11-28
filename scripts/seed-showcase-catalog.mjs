import { createHash } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/index.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const required = ["DATABASE_URL", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_BASE_URL"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required setting: ${key}`);

const publicBase = process.env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "");
const storage = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const photos = {
  floral: { id: "6858596", author: "Jill Burrow", description: "preserved flowers in a clear resin tray" },
  tray: { id: "10526306", author: "Mavluda Tashbaeva", description: "resin tray styled with small keepsakes" },
  pressed: { id: "10753701", author: "Merve Bayar", description: "pressed-flower resin artwork in a frame" },
  process: { id: "7256642", author: "Thirdman", description: "a maker pouring resin over a blue artwork" },
};

async function fetchPhoto(photo) {
  const response = await fetch(`https://images.pexels.com/photos/${photo.id}/pexels-photo-${photo.id}.jpeg?auto=compress&cs=tinysrgb&w=1400`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Pexels photo ${photo.id} returned HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 10_000 || bytes.byteLength > 8 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error(`Pexels photo ${photo.id} did not return a valid JPEG`);
  return bytes;
}

async function upload(key, bytes) {
  await storage.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, Body: bytes, ContentType: "image/jpeg", CacheControl: "public, max-age=31536000, immutable" }));
  return `${publicBase}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

const catalog = [
  {
    category: { name: "Botanical Resin · Sample", slug: "sample-botanical-resin", description: "A showcase collection of botanical resin forms. Sample imagery and listings for preview; replace with original studio inventory before orders open.", displayOrder: 10 },
    product: { name: "Sample · Botanical Bloom Tray", slug: "sample-botanical-bloom-tray", sku: "HRA-SAMPLE-001", price: "5800.00", photo: "floral", photoAlt: "Illustrative floral resin tray photographed by Jill Burrow via Pexels; not Habel inventory." },
  },
  {
    category: { name: "Decorative Trays · Sample", slug: "sample-decorative-trays", description: "A showcase collection of resin trays and table accents. Sample imagery and listings for preview; replace with original studio inventory before orders open.", displayOrder: 20 },
    product: { name: "Sample · Coastal Keepsake Tray", slug: "sample-coastal-keepsake-tray", sku: "HRA-SAMPLE-002", price: "4200.00", photo: "tray", photoAlt: "Illustrative resin tray styled with keepsakes, photographed by Mavluda Tashbaeva via Pexels; not Habel inventory." },
  },
  {
    category: { name: "Pressed Flower Art · Sample", slug: "sample-pressed-flower-art", description: "A showcase collection of pressed-flower resin wall art. Sample imagery and listings for preview; replace with original studio inventory before orders open.", displayOrder: 30 },
    product: { name: "Sample · Wildflower Resin Panel", slug: "sample-wildflower-resin-panel", sku: "HRA-SAMPLE-003", price: "6500.00", photo: "pressed", photoAlt: "Illustrative pressed-flower resin artwork photographed by Merve Bayar via Pexels; not Habel inventory." },
  },
];

try {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("An administrator account is required to record sample catalog changes.");

  const downloaded = Object.fromEntries(await Promise.all(Object.entries(photos).map(async ([name, photo]) => [name, await fetchPhoto(photo)])));
  const heroUrl = await upload("site/pexels-floral-tray.jpg", downloaded.floral);
  const studioUrl = await upload("site/pexels-resin-process.jpg", downloaded.process);
  const customUrl = await upload("site/pexels-pressed-flower-art.jpg", downloaded.pressed);
  const trayUrl = await upload("site/pexels-resin-tray.jpg", downloaded.tray);

  const categoryRecords = new Map();
  for (const item of catalog) {
    const photo = photos[item.product.photo];
    const imageKey = `site/pexels-${item.product.photo === "pressed" ? "pressed-flower-art" : item.product.photo === "floral" ? "floral-tray" : "resin-tray"}.jpg`;
    const categoryImageUrl = `${publicBase}/${imageKey}`;
    const existed = await prisma.category.findUnique({ where: { slug: item.category.slug }, select: { id: true } });
    const category = await prisma.category.upsert({
      where: { slug: item.category.slug },
      create: { ...item.category, imageUrl: categoryImageUrl, imageAlt: `Sample ${photo.description}; Pexels photo by ${photo.author}.`, isActive: true },
      update: { ...item.category, imageUrl: categoryImageUrl, imageAlt: `Sample ${photo.description}; Pexels photo by ${photo.author}.`, isActive: true },
    });
    if (!existed) await prisma.auditLog.create({ data: { actorId: admin.id, action: "CATEGORY_CREATED", entityType: "Category", entityId: category.id, afterData: { name: category.name, slug: category.slug, showcaseSample: true } } });
    categoryRecords.set(item.category.slug, category);

    const product = item.product;
    const productBefore = await prisma.product.findUnique({ where: { sku: product.sku }, select: { id: true } });
    const created = await prisma.product.upsert({
      where: { sku: product.sku },
      create: {
        name: product.name,
        slug: product.slug,
        description: `SHOWCASE SAMPLE — this listing is for layout and checkout-flow testing only; it is not currently available to purchase. The photo is licensed stock imagery by ${photo.author} via Pexels, not a photograph of Habel Resin Art Gallery inventory. Replace the image, price and product details with an actual studio piece before accepting orders.`,
        productType: "READY_MADE",
        price: product.price,
        currency: "KES",
        categoryId: category.id,
        sku: product.sku,
        dimensions: "Sample dimensions — replace with measured product details",
        materials: "Sample listing — confirm materials with the studio before launch",
        careInstructions: "Sample content only. Add care guidance for the actual artwork before launch.",
        stockTrackingEnabled: true,
        fragile: true,
        packagingInstructions: "Showcase sample. Do not fulfil; confirm real stock before opening sales.",
        isPublished: true,
        featured: true,
        inventory: { create: { quantityOnHand: 0, lowStockThreshold: 1 } },
      },
      update: {
        name: product.name,
        slug: product.slug,
        categoryId: category.id,
        isPublished: true,
        featured: true,
      },
    });
    if (!productBefore) await prisma.auditLog.create({ data: { actorId: admin.id, action: "PRODUCT_CREATED", entityType: "Product", entityId: created.id, afterData: { name: created.name, sku: created.sku, isPublished: true, showcaseSample: true } } });
    await prisma.inventory.upsert({ where: { productId: created.id }, create: { productId: created.id, quantityOnHand: 0, lowStockThreshold: 1 }, update: {} });

    const objectDigest = createHash("sha256").update(product.sku).digest("hex").slice(0, 32);
    const storageKey = `products/${created.id}/${objectDigest}.jpg`;
    const imageUrl = await upload(storageKey, downloaded[product.photo]);
    const existingImage = await prisma.productImage.findFirst({ where: { productId: created.id, storageKey }, select: { id: true } });
    if (!existingImage) await prisma.productImage.create({ data: { productId: created.id, imageUrl, storageKey, altText: product.photoAlt, displayOrder: 0, isPrimary: true } });
    else await prisma.productImage.update({ where: { id: existingImage.id }, data: { imageUrl, altText: product.photoAlt, isPrimary: true } });
  }

  console.log(`SHOWCASE_SEED=PASS categories=${categoryRecords.size} products=${catalog.length} stock=0 images=7`);
  console.log(`SITE_ASSETS=${[heroUrl, studioUrl, customUrl, trayUrl].map((url) => new URL(url).pathname).join(",")}`);
} finally {
  storage.destroy();
  await prisma.$disconnect();
}
