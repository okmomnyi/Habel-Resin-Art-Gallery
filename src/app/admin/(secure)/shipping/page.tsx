import { AdminJsonForm } from "@/components/admin/AdminJsonForm";
import { listAdminShippingOptions } from "@/modules/shipping/admin-service";
import { requireAdminPageActor } from "@/modules/admin/auth";

export const metadata = { title: "Delivery options · Studio administration" };

export default async function AdminShippingPage() {
  await requireAdminPageActor();
  const options = await listAdminShippingOptions();
  return <div>
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Order fulfilment</p><h1 className="mt-2 font-serif text-4xl">Delivery options</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Set the delivery services and prices customers can choose at checkout. Add only rates approved by the studio; checkout stays unavailable until at least one option is active.</p>
    <div className="mt-8 grid gap-8 xl:grid-cols-[1.2fr_.8fr]">
      <section><h2 className="font-serif text-2xl">Configured options</h2><div className="mt-4 space-y-4">{options.map((option) => <article key={option.id} className="border border-border bg-surface p-5"><div className="mb-4 flex flex-wrap items-baseline justify-between gap-3"><div><h3 className="font-serif text-xl">{option.name}</h3><p className="mt-1 text-xs text-muted">{option.code} · {option.provider}{option.estimatedDays ? ` · ${option.estimatedDays} days` : ""}</p></div><p className="text-sm">KES {option.amount.toFixed(2)} · {option.isActive ? "Active" : "Inactive"}</p></div><AdminJsonForm endpoint={`/api/admin/shipping-options/${option.id}`} method="PATCH" submitLabel="Save option" className="grid gap-3 sm:grid-cols-2" fields={[
        { name: "code", label: "Code", required: true, defaultValue: option.code }, { name: "name", label: "Customer-facing name", required: true, defaultValue: option.name }, { name: "amount", label: "Delivery price (KES)", required: true, defaultValue: option.amount.toFixed(2) }, { name: "estimatedDays", label: "Estimated days", type: "number", defaultValue: option.estimatedDays ?? "" }, { name: "provider", label: "Courier / booking type", required: true, defaultValue: option.provider }, { name: "displayOrder", label: "Sort order", type: "number", defaultValue: option.displayOrder }, { name: "isActive", label: "Available at checkout", type: "checkbox", defaultValue: option.isActive },
      ]}/></article>)}{!options.length && <p className="border border-border bg-surface p-5 text-sm text-muted">No database delivery options yet. Configure the first approved service to enable checkout.</p>}</div></section>
      <section className="h-fit border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Add delivery option</h2><AdminJsonForm endpoint="/api/admin/shipping-options" submitLabel="Add option" className="mt-5 grid gap-3" fields={[
        { name: "code", label: "Unique code", required: true, placeholder: "nairobi_courier" }, { name: "name", label: "Customer-facing name", required: true, placeholder: "Courier · Nairobi" }, { name: "amount", label: "Delivery price (KES)", required: true, placeholder: "500.00" }, { name: "estimatedDays", label: "Estimated days", type: "number" }, { name: "provider", label: "Courier / booking type", required: true, placeholder: "Manual courier booking" }, { name: "displayOrder", label: "Sort order", type: "number", defaultValue: 0 }, { name: "isActive", label: "Available at checkout", type: "checkbox", defaultValue: true },
      ]}/><p className="mt-3 text-xs leading-5 text-muted">This records a checkout rate only; courier booking and tracking remain manual.</p></section>
    </div>
  </div>;
}
