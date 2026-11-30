"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type ProductOption = { id: string; name: string; sku: string; price: string };
const labelClass = "grid min-w-0 content-start gap-1.5 text-xs font-medium";
const controlClass = "min-h-11 w-full min-w-0 border border-border bg-surface px-3 py-2 text-sm";

export function ExternalSaleEntry({ products }: { products: ProductOption[] }) {
  const router = useRouter();
  const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false); const [key, setKey] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setStatus(""); const formElement = event.currentTarget; const form = new FormData(formElement);
    const product = products.find((item) => item.id === form.get("productId"));
    if (!product) { setStatus("Select a product."); setBusy(false); return; }
    const body = { channel: String(form.get("channel")), soldAt: new Date(String(form.get("soldAt"))).toISOString(), notes: String(form.get("notes") ?? ""), items: [{ productId: product.id, quantity: Number(form.get("quantity")), unitPrice: String(form.get("unitPrice")) }] };
    try {
      const response = await fetch("/api/admin/external-sales", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(body) });
      const result = await response.json(); if (!response.ok) throw new Error(result?.error?.message ?? "Could not save sale");
      setStatus(`Sale ${result.data.saleReference} saved and stock deducted.`); formElement.reset(); setKey(crypto.randomUUID()); router.refresh();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save sale"); }
    finally { setBusy(false); }
  }
  return <div className="@container">
    {products.length === 0 ? <p className="text-sm text-muted">No ready-made artwork currently has available stock.</p> : <form onSubmit={submit} className="space-y-5">
    <fieldset className="grid min-w-0 grid-cols-1 gap-4 @xs:grid-cols-2">
      <legend className="sr-only">Artwork and price</legend>
      <label className={`${labelClass} col-span-full`}>Product
        <select name="productId" required className={controlClass}>
          <option value="">Choose artwork…</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku} · KSh {p.price}</option>)}
        </select>
      </label>
      <label className={labelClass}>Quantity
        <input name="quantity" type="number" min="1" max="1000" defaultValue="1" required className={controlClass}/>
      </label>
      <label className={labelClass}>Actual unit price (KES)
        <input name="unitPrice" type="text" inputMode="decimal" required placeholder="12500.00" className={controlClass}/>
      </label>
    </fieldset>
    <fieldset className="grid min-w-0 grid-cols-1 gap-4 border-t border-border pt-5 @lg:grid-cols-2">
      <legend className="sr-only">Sale details</legend>
      <label className={labelClass}>Sales channel
        <select name="channel" className={controlClass}>
          {["INSTAGRAM", "FACEBOOK", "WHATSAPP", "EXHIBITION", "PHYSICAL_SHOP", "DIRECT_SALE", "OTHER"].map((channel) => <option key={channel} value={channel}>{channel.replaceAll("_", " ")}</option>)}
        </select>
      </label>
      <label className={labelClass}>Sale date and time
        <input name="soldAt" type="datetime-local" required defaultValue={new Date().toISOString().slice(0, 16)} className={controlClass}/>
      </label>
      <label className={`${labelClass} col-span-full`}>Notes (optional)
        <textarea name="notes" maxLength={1000} rows={3} className={`${controlClass} resize-y`}/>
      </label>
    </fieldset>
    <div className="border-t border-border pt-4">
      <button disabled={busy} className="min-h-11 w-full bg-charcoal px-5 py-2 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50 @xs:w-auto">{busy ? "Recording…" : "Record sale"}</button>
    </div>
    </form>}
    <p role="status" className="mt-2 text-sm text-muted wrap-anywhere empty:sr-only">{status}</p>
  </div>;
}
