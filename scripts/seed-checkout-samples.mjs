import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/index.js";
import { testPickupCode, testProductSlugPrefix } from "../src/modules/shipping/test-pickup.ts";

const samples = [
  ["meadow-tray", "Meadow Flower Tray", "25.00", 8, "floral-tray", "Jill Burrow", "Resin and preserved flowers"],
  ["amber-dish", "Amber Keepsake Dish", "40.00", 8, "resin-tray", "Mavluda Tashbaeva", "Amber resin"],
  ["fern-study", "Pressed Fern Study", "55.00", 6, "pressed-flower-art", "Merve Bayar", "Pressed botanicals and resin"],
  ["tide-panel", "Tide Pool Panel", "70.00", 6, "resin-process", "Thirdman", "Blue pigmented resin"],
  ["petal-frame", "Petal Frame", "85.00", 4, "pressed-flower-art", "Merve Bayar", "Pressed flowers and wood"],
  ["dusk-tray", "Dusk Catchall Tray", "95.00", 0, "resin-tray", "Mavluda Tashbaeva", "Tinted resin"],
];
const apply = process.argv.includes("--apply");
if (process.argv.slice(2).some(arg => arg !== "--apply")) throw new Error("Usage: catalog:seed-checkout [-- --apply]");
if (!process.env.DATABASE_URL || !process.env.R2_PUBLIC_BASE_URL) throw new Error("Set DATABASE_URL and R2_PUBLIC_BASE_URL before running this seed.");
const media = new URL(process.env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "") + "/site/");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const source = "checkout-test-seed";

try {
  await db.$transaction(async tx => {
    const categorySlug = "checkout-tests";
    let category = await tx.category.findUnique({ where: { slug: categorySlug } });
    if (category && category.name !== "Checkout tests") throw new Error("Checkout test collection slug is already in use.");
    if (!category && apply) {
      category = await tx.category.create({ data: {
        name: "Checkout tests", slug: categorySlug, description: "Illustrative samples for testing the cart and unpaid checkout. These pieces will not be fulfilled.", displayOrder: 90,
        imageUrl: new URL("pexels-floral-tray.jpg", media).href, imageAlt: "Illustrative botanical tray by Jill Burrow / Pexels.",
      } });
      await tx.auditLog.create({ data: { action: "CATEGORY_CREATED", entityType: "Category", entityId: category.id, afterData: { source, slug: categorySlug } } });
    }

    for (const [index, [suffix, title, price, stock, photo, credit, materials]] of samples.entries()) {
      const sku = `HRA-CHECKOUT-${String(index + 1).padStart(3, "0")}`;
      const slug = testProductSlugPrefix + suffix;
      const existing = await tx.product.findFirst({ where: { OR: [{ sku }, { slug }] }, select: { sku: true, slug: true } });
      if (existing) {
        if (existing.sku !== sku || existing.slug !== slug) throw new Error(`SKU or slug collision: ${sku}`);
        console.log(`Keep ${sku}: existing stock, reservations and publishing state unchanged.`);
        continue;
      }
      console.log(`${apply ? "Create" : "Would create"} ${sku}: ${title}, KSh ${price}, initial stock ${stock}.`);
      if (!apply) continue;
      const product = await tx.product.create({ data: {
        name: `Test · ${title}`, sku, slug, categoryId: category.id, productType: "READY_MADE", price, materials,
        description: `Checkout test item only. No physical piece will be supplied. Add it to your cart, choose test pickup and create an unpaid order. Cancel the unpaid order to release stock; do not initiate payment. Illustrative photo: ${credit} / Pexels.`,
        packagingInstructions: "Checkout test only. Do not fulfil.", isPublished: true, stockTrackingEnabled: true,
        images: { create: { imageUrl: new URL(`pexels-${photo}.jpg`, media).href, altText: `Illustrative photo for ${title} by ${credit} / Pexels; not studio inventory.`, isPrimary: true } },
        inventory: { create: { quantityOnHand: stock } },
        ...(stock > 0 ? { movements: { create: { movementType: "ADJUSTMENT", referenceType: "ADJUSTMENT", quantity: stock, reason: "Initial checkout test inventory" } } } : {}),
      } });
      await tx.auditLog.create({ data: { action: "PRODUCT_CREATED", entityType: "Product", entityId: product.id, afterData: { source, sku, initialStock: stock } } });
    }

    const pickup = await tx.shippingOption.findUnique({ where: { code: testPickupCode } });
    if (pickup) {
      console.log(`Keep existing test pickup (active: ${pickup.isActive}); no delivery rates changed.`);
      return;
    }
    // The first database rate replaces environment-based rates for the entire shop.
    if (await tx.shippingOption.count() === 0 && JSON.parse(process.env.CHECKOUT_SHIPPING_OPTIONS_JSON || "[]").length) {
      throw new Error("Migrate the existing environment delivery rates before adding a database test pickup.");
    }
    const sellable = await tx.product.count({ where: {
      isPublished: true, deletedAt: null, NOT: { slug: { startsWith: testProductSlugPrefix } },
      OR: [{ productType: "MADE_TO_ORDER" }, { stockTrackingEnabled: false }, { inventory: { some: { variantId: null, quantityOnHand: { gt: db.inventory.fields.quantityReserved } } } }],
    } });
    if (sellable) throw new Error("Non-test items are already purchasable. Set up test pickup on a separate test catalogue instead.");
    console.log(`${apply ? "Create" : "Would create"} KSh 0 test pickup; no fulfilment.`);
    if (apply) {
      const rate = await tx.shippingOption.create({ data: { code: testPickupCode, name: "Test pickup — no fulfilment", provider: "Checkout testing", amount: "0.00", displayOrder: 999 } });
      await tx.auditLog.create({ data: { action: "SHIPPING_OPTION_CREATED", entityType: "ShippingOption", entityId: rate.id, afterData: { source, code: testPickupCode } } });
    }
  }, { isolationLevel: "Serializable", maxWait: 20000, timeout: 60000 });
  console.log(apply ? "Checkout sample transaction committed." : "Dry run only. Pass --apply to write these records.");
} catch (error) {
  console.error("Checkout sample transaction failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
