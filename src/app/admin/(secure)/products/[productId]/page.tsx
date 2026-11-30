import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { listAdminCategories } from "@/modules/admin/service";
import { AdminActionButton, AdminJsonForm } from "@/components/admin/AdminJsonForm";
import { ProductImageManager } from "@/components/admin/ProductImageManager";

type Props = { params: Promise<{ productId: string }> };
export default async function AdminProductDetailPage({ params }: Props) {
  const { productId } = await params;
  await requireAdminPageActor();
  const [product, categories] = await Promise.all([prisma.product.findUnique({ where: { id: productId }, include: { category: true, images: { orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }] }, inventory: true, variants: { include: { inventory: true } } } }), listAdminCategories()]);
  if (!product) notFound();
  const base = product.inventory.find((row) => row.variantId === null);
  return <div><Link href="/admin/products" className="text-xs text-muted underline underline-offset-4">← Products</Link><p className="mt-6 text-[10px] uppercase tracking-[0.2em] text-sage">Product record</p><h1 className="mt-2 font-serif text-4xl">{product.name}</h1><p className="mt-2 text-xs text-muted">{product.sku} · {product.category?.name ?? "Uncategorised"}</p>
    <div className="mt-8 grid gap-8 xl:grid-cols-[1fr_360px]"><section className="space-y-8"><div className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Edit details</h2><div className="mt-5"><AdminJsonForm endpoint={`/api/admin/products/${product.id}`} method="PATCH" submitLabel="Save changes" fields={[
      { name: "name", label: "Name", defaultValue: product.name }, { name: "slug", label: "Slug", defaultValue: product.slug }, { name: "sku", label: "SKU", defaultValue: product.sku }, { name: "description", label: "Description", type: "textarea", defaultValue: product.description },
      { name: "price", label: "Price (KES)", defaultValue: product.price.toFixed(2) }, { name: "compareAtPrice", label: "Compare at price", defaultValue: product.compareAtPrice?.toFixed(2) },
      { name: "productType", label: "Product type", type: "select", defaultValue: product.productType, options: [{ value: "READY_MADE", label: "Ready made" }, { value: "MADE_TO_ORDER", label: "Made to order" }] },
      { name: "categoryId", label: "Collection", type: "select", defaultValue: product.categoryId ?? "", options: categories.map((category) => ({ value: category.id, label: category.name })) },
      { name: "materials", label: "Materials", defaultValue: product.materials ?? "" }, { name: "dimensions", label: "Dimensions", defaultValue: product.dimensions ?? "" }, { name: "careInstructions", label: "Care instructions", type: "textarea", defaultValue: product.careInstructions ?? "" },
      { name: "preparationDays", label: "Preparation days", type: "number", defaultValue: product.preparationDays ?? "" }, { name: "stockTrackingEnabled", label: "Track stock", type: "checkbox", defaultValue: product.stockTrackingEnabled }, { name: "fragile", label: "Fragile", type: "checkbox", defaultValue: product.fragile }, { name: "featured", label: "Featured", type: "checkbox", defaultValue: product.featured }, { name: "isPublished", label: "Published", type: "checkbox", defaultValue: product.isPublished },
    ]}/></div></div><ProductImageManager productId={product.id} initialImages={product.images.map((image) => ({ id: image.id, imageUrl: image.imageUrl, altText: image.altText, isPrimary: image.isPrimary, displayOrder: image.displayOrder }))}/></section>
    <aside className="space-y-6"><section className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Inventory</h2><p className="mt-2 text-sm">On hand: {base?.quantityOnHand ?? 0} · Reserved: {base?.quantityReserved ?? 0} · Available: {(base?.quantityOnHand ?? 0) - (base?.quantityReserved ?? 0)}</p><AdminJsonForm endpoint={`/api/admin/products/${product.id}/stock`} submitLabel="Record adjustment" className="mt-4 grid gap-3" fields={[{ name: "delta", label: "Quantity change (+/-)", type: "number", required: true }, { name: "reason", label: "Reason", required: true }, { name: "variantId", label: "Variant ID (optional)" }]}/><p className="mt-3 text-xs text-muted">Every adjustment is recorded in the inventory movement history.</p></section>
      <section className="border border-border bg-surface p-5"><h2 className="font-serif text-xl">Publication</h2><p className="mt-2 text-xs text-muted">{product.deletedAt ? "Archived" : product.isPublished ? "Visible in the shop" : "Draft"}</p><div className="mt-4"><AdminActionButton endpoint={`/api/admin/products/${product.id}`} label="Archive product" method="DELETE" body={{}}/></div></section></aside></div>
  </div>;
}
