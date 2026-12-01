import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma";
import type { StoreCollection, StoreProduct } from "@/components/storefront/types";
import type { CatalogFilters } from "./filters";
import { cache } from "react";
import { releaseDueReservations } from "@/modules/orders/expiration";

const refreshCatalogStock = cache(() => releaseDueReservations());

function toStoreProduct(product: {
  id: string; slug: string; name: string; price: { toFixed: (digits?: number) => string };
  productType: string; category: { name: string } | null;
  images: { imageUrl: string; altText: string; isPrimary: boolean; displayOrder: number }[];
  inventory: { quantityOnHand: number; quantityReserved: number; variantId: string | null }[];
  preparationDays: number | null; featured: boolean; stockTrackingEnabled: boolean;
}): StoreProduct {
  const image = [...product.images].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.displayOrder - b.displayOrder)[0];
  const madeToOrder = product.productType === "MADE_TO_ORDER";
  const inventory = product.inventory.find((entry) => entry.variantId === null);
  const available = !product.stockTrackingEnabled || Boolean(inventory && inventory.quantityOnHand - inventory.quantityReserved > 0);
  const availability = madeToOrder
    ? `Made to order${product.preparationDays ? ` · ${product.preparationDays} days` : ""}`
    : available ? "Ready to ship" : "Currently unavailable";
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: `KSh ${Number(product.price.toFixed(2)).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`,
    productType: madeToOrder ? "MADE_TO_ORDER" : "READY_MADE",
    category: product.category?.name ?? null,
    imageUrl: image?.imageUrl ?? null,
    imageAlt: image?.altText ?? null,
    availability,
    featured: product.featured,
    availableQuantity: madeToOrder || !product.stockTrackingEnabled ? null : inventory ? Math.max(0, inventory.quantityOnHand - inventory.quantityReserved) : 0,
  };
}

/** Public product reads are always scoped to published and non-deleted records. */
function publicWhere(filters: CatalogFilters): Prisma.ProductWhereInput {
  return {
      isPublished: true,
      deletedAt: null,
      ...(filters.priceError ? { id: { in: [] } } : { price: { gte: filters.minPrice, lte: filters.maxPrice } }),
      ...(filters.category ? { category: { slug: filters.category, isActive: true } } : {}),
      ...(filters.availability === "ready" ? { productType: "READY_MADE" } : {}),
      ...(filters.availability === "made-to-order" ? { productType: "MADE_TO_ORDER" } : {}),
      ...(filters.availability === "in-stock" ? {
        productType: "READY_MADE",
        AND: [{ OR: [
          { stockTrackingEnabled: false },
          { inventory: { some: { variantId: null, quantityOnHand: { gt: prisma.inventory.fields.quantityReserved } } } },
        ] }],
      } : {}),
      ...(filters.query ? { OR: [
        { name: { contains: filters.query, mode: "insensitive" } },
        { description: { contains: filters.query, mode: "insensitive" } },
        { materials: { contains: filters.query, mode: "insensitive" } },
      ] } : {}),
  };
}

export async function getPublicProducts(filters: CatalogFilters = {}, take = 48, skip = 0): Promise<StoreProduct[]> {
  await refreshCatalogStock();
  const products = await prisma.product.findMany({
    where: publicWhere(filters),
    include: { category: { select: { name: true } }, images: true, inventory: { where: { variantId: null }, take: 1 } },
    orderBy: [filters.sort === "price-asc" ? { price: "asc" } : filters.sort === "price-desc" ? { price: "desc" } : { createdAt: "desc" }, { id: "asc" }],
    take, skip,
  });
  return products.map(toStoreProduct);
}

export async function getPublicProductPage(filters: CatalogFilters, requested: number) {
  await refreshCatalogStock();
  const size = 24;
  const total = await prisma.product.count({ where: publicWhere(filters) });
  const pages = Math.max(1, Math.ceil(total / size)), page = Math.min(requested, pages);
  const products = await getPublicProducts(filters, size, (page - 1) * size);
  return { products, total, page, pages };
}

export async function getPublicProductsByIds(ids: string[]): Promise<StoreProduct[]> {
  if (ids.length === 0) return [];
  await releaseDueReservations({ items: { some: { productId: { in: ids } } } });
  const products = await prisma.product.findMany({
    where: { id: { in: ids }, isPublished: true, deletedAt: null },
    include: { category: { select: { name: true } }, images: true, inventory: { where: { variantId: null }, take: 1 } },
  });
  return products.map(toStoreProduct);
}

export async function getFeaturedPublicProducts(): Promise<StoreProduct[]> {
  await refreshCatalogStock();
  const products = await prisma.product.findMany({
    where: { isPublished: true, deletedAt: null, featured: true },
    include: { category: { select: { name: true } }, images: true, inventory: { where: { variantId: null }, take: 1 } },
    orderBy: { createdAt: "desc" },
    take: 4,
  });
  return products.map(toStoreProduct);
}

export async function getPublicProductBySlug(slug: string) {
  await refreshCatalogStock();
  const product = await prisma.product.findFirst({
    where: { slug, isPublished: true, deletedAt: null },
    include: { category: true, images: { orderBy: { displayOrder: "asc" } }, inventory: { where: { variantId: null }, take: 1 },
      reviews: { where: { isApproved: true }, select: { rating: true, comment: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 20 } },
  });
  if (!product) return null;
  return {
    ...toStoreProduct(product),
    reviews: product.reviews,
    description: product.description,
    dimensions: product.dimensions,
    materials: product.materials,
    careInstructions: product.careInstructions,
    preparationDays: product.preparationDays,
    fragile: product.fragile,
    images: product.images.map((image) => ({ url: image.imageUrl, alt: image.altText })),
  };
}

export async function getPublicCollections(take?: number): Promise<StoreCollection[]> {
  const categories = await prisma.category.findMany({
    where: { isActive: true, products: { some: { isPublished: true, deletedAt: null } } },
    include: { products: { where: { isPublished: true, deletedAt: null }, include: { images: { orderBy: { displayOrder: "asc" } } }, take: 1 } },
    orderBy: { displayOrder: "asc" },
    take,
  });
  return categories.map((category) => ({ name: category.name, description: category.description ?? "Explore the work in this collection.", slug: category.slug, imageUrl: category.imageUrl ?? category.products[0]?.images[0]?.imageUrl ?? null }));
}

export async function getPublicCategories(): Promise<{ name: string; slug: string }[]> {
  return prisma.category.findMany({ where: { isActive: true, products: { some: { isPublished: true, deletedAt: null } } }, select: { name: true, slug: true }, orderBy: { displayOrder: "asc" } });
}
