import Link from "next/link";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { listAdminCategories, listAdminProducts } from "@/modules/admin/service";
import { AdminJsonForm } from "@/components/admin/AdminJsonForm";
import { AdminActionButton } from "@/components/admin/AdminJsonForm";

export default async function AdminProductsPage() {
  await requireAdminPageActor();
  const [products, categories] = await Promise.all([listAdminProducts(), listAdminCategories()]);
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Catalogue</p><h1 className="mt-2 font-serif text-4xl">Products</h1>
    <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.8fr)]">
      <section><h2 className="font-serif text-2xl">All artwork</h2><div className="mt-4 space-y-3">{products.map((product) => { const available = product.inventory.reduce((total, row) => total + row.quantityOnHand - row.quantityReserved, 0); return <div key={product.id} className="border border-border bg-surface p-4"><Link href={`/admin/products/${product.id}`} className="block transition hover:border-sage"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-serif text-xl">{product.name}</h3><p className="mt-1 text-xs text-muted">{product.sku} · {product.category?.name ?? "Uncategorised"} · {product.productType.replaceAll("_", " ")}</p></div><div className="text-right"><p className="text-sm">KSh {product.price.toFixed(2)}</p><p className="mt-1 text-xs text-muted">{product.deletedAt ? "Archived" : product.isPublished ? "Published" : "Draft"} · {product.stockTrackingEnabled ? `${available} available` : "Stock not tracked"}</p></div></div></Link>{product.deletedAt && <div className="mt-3"><AdminActionButton endpoint={`/api/admin/products/${product.id}/restore`} method="POST" label="Restore as draft" body={{}}/></div>}</div>; })}{products.length === 0 && <p className="text-sm text-muted">No products yet. Add your first piece using the form.</p>}</div></section>
      <section className="h-fit border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Add artwork</h2><p className="mb-5 mt-2 text-xs leading-5 text-muted">Save the artwork details first. Next, upload up to 12 photos or add hosted image links. Leave “Publish now” unchecked to prepare the gallery privately.</p><AdminJsonForm endpoint="/api/admin/products" createdHref="/admin/products/{id}#photos" submitLabel="Save and add photos" className="grid gap-3" fields={[
        { name: "name", label: "Name", required: true }, { name: "slug", label: "URL slug", required: true, placeholder: "blue-tide-resin" }, { name: "sku", label: "SKU", required: true },
        { name: "description", label: "Description", type: "textarea", required: true }, { name: "price", label: "Price (KES)", required: true, placeholder: "12500.00" },
        { name: "compareAtPrice", label: "Original price (optional)" }, { name: "productType", label: "Product model", type: "select", required: true, options: [{ value: "READY_MADE", label: "Ready made" }, { value: "MADE_TO_ORDER", label: "Made to order" }] },
        { name: "categoryId", label: "Collection", type: "select", options: categories.map((category) => ({ value: category.id, label: category.name })) },
        { name: "materials", label: "Materials" }, { name: "dimensions", label: "Dimensions" }, { name: "careInstructions", label: "Care instructions", type: "textarea" },
        { name: "preparationDays", label: "Preparation days" , type: "number"}, { name: "initialStock", label: "Initial stock", type: "number", defaultValue: 0 },
        { name: "stockTrackingEnabled", label: "Track stock", type: "checkbox", defaultValue: true }, { name: "fragile", label: "Fragile", type: "checkbox" },
        { name: "packagingInstructions", label: "Packaging instructions", type: "textarea" }, { name: "featured", label: "Feature on storefront", type: "checkbox" }, { name: "isPublished", label: "Publish now", type: "checkbox" },
      ]}/></section>
    </div>
  </div>;
}
