import { listAdminCategories } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { AdminJsonForm, AdminActionButton } from "@/components/admin/AdminJsonForm";

export default async function AdminCategoriesPage() {
  await requireAdminPageActor();
  const categories = await listAdminCategories();
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Catalogue</p><h1 className="mt-2 font-serif text-4xl">Collections</h1><div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
    <section><h2 className="font-serif text-2xl">Collections in the catalogue</h2><div className="mt-4 divide-y divide-border border-y border-border bg-surface">{categories.map((category) => <div key={category.id} className="flex flex-wrap items-center justify-between gap-4 p-4"><div><p className="font-serif text-xl">{category.name}</p><p className="mt-1 text-xs text-muted">/{category.slug} · {category._count.products} products · {category.isActive ? "Active" : "Hidden"}</p></div><AdminActionButton endpoint={`/api/admin/categories/${category.id}`} method={category.isActive ? "DELETE" : "PATCH"} label={category.isActive ? "Deactivate" : "Reactivate"} body={category.isActive ? {} : { isActive: true }}/></div>)}{!categories.length && <p className="p-4 text-sm text-muted">No collections yet.</p>}</div></section>
    <section className="h-fit border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Add collection</h2><AdminJsonForm endpoint="/api/admin/categories" submitLabel="Create collection" className="mt-5 grid gap-3" fields={[{ name: "name", label: "Name", required: true }, { name: "slug", label: "Slug", required: true }, { name: "description", label: "Description", type: "textarea" }, { name: "displayOrder", label: "Display order", type: "number", defaultValue: 0 }, { name: "isActive", label: "Active", type: "checkbox", defaultValue: true }]}/></section>
  </div></div>;
}
