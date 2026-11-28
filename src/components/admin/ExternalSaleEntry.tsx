"use client";

import { FormEvent, useState } from "react";

type ProductOption = { id: string; name: string; sku: string; price: string };
export function ExternalSaleEntry({ products }: { products: ProductOption[] }) {
  const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false); const [key, setKey] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setStatus(""); const formElement = event.currentTarget; const form = new FormData(formElement);
    const product = products.find((item) => item.id === form.get("productId"));
    if (!product) { setStatus("Select a product."); setBusy(false); return; }
    const body = { channel: String(form.get("channel")), soldAt: new Date(String(form.get("soldAt"))).toISOString(), notes: String(form.get("notes") ?? ""), items: [{ productId: product.id, quantity: Number(form.get("quantity")), unitPrice: String(form.get("unitPrice")) }] };
    try {
      const response = await fetch("/api/admin/external-sales", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(body) });
      const result = await response.json(); if (!response.ok) throw new Error(result?.error?.message ?? "Could not save sale");
      setStatus(`Sale ${result.data.saleReference} saved and stock deducted.`); formElement.reset(); setKey(crypto.randomUUID());
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save sale"); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-4">
    <label className="grid gap-1.5 text-xs font-medium">Product<select name="productId" required className="border border-border bg-surface px-3 py-2 text-sm"><option value="">Choose artwork…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku} · KSh {p.price}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">Quantity<input name="quantity" type="number" min="1" max="1000" defaultValue="1" required className="border border-border px-3 py-2 text-sm"/></label><label className="grid gap-1.5 text-xs font-medium">Actual unit price (KES)<input name="unitPrice" type="text" inputMode="decimal" required placeholder="12500.00" className="border border-border px-3 py-2 text-sm"/></label></div>
    <label className="grid gap-1.5 text-xs font-medium">Sales channel<select name="channel" className="border border-border bg-surface px-3 py-2 text-sm">{["INSTAGRAM", "FACEBOOK", "WHATSAPP", "EXHIBITION", "PHYSICAL_SHOP", "DIRECT_SALE", "OTHER"].map((channel) => <option key={channel} value={channel}>{channel.replaceAll("_", " ")}</option>)}</select></label>
    <label className="grid gap-1.5 text-xs font-medium">Sale date and time<input name="soldAt" type="datetime-local" required defaultValue={new Date().toISOString().slice(0, 16)} className="border border-border px-3 py-2 text-sm"/></label>
    <label className="grid gap-1.5 text-xs font-medium">Notes (optional)<textarea name="notes" maxLength={1000} className="min-h-20 border border-border px-3 py-2 text-sm"/></label>
    <button disabled={busy || products.length === 0} className="w-fit bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">{busy ? "Recording…" : "Record sale"}</button><p role="status" className="min-h-5 text-xs text-muted">{status}</p>
  </form>;
}
