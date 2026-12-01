import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/app-url";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = appUrl();
  const products = await prisma.product.findMany({ where: { isPublished: true, deletedAt: null }, select: { slug: true, updatedAt: true }, orderBy: { slug: "asc" } });
  return [...["/", "/shop", "/collections", "/our-story", "/custom-artwork", "/contact", "/returns", "/shipping", "/terms", "/privacy"].map(path => ({ url: new URL(path, origin).href })),
    ...products.map(p => ({ url: new URL(`/shop/${encodeURIComponent(p.slug)}`, origin).href, lastModified: p.updatedAt }))];
}
