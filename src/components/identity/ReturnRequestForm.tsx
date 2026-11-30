"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PhotoField } from "@/components/CustomerPhotos";

export function ReturnRequestForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const formElement = event.currentTarget; const form = new FormData(formElement);
    try {
      form.set("orderId", orderId);
      const response = await fetch(`/api/orders/${orderId}/returns`, { method: "POST", body: form });
      const result = await response.json(); if (!response.ok || !result.data?.trackingNumber) throw new Error(result?.error?.message ?? "Could not confirm this return request.");
      setMessage(`Your return reference is ${result.data.trackingNumber}. Follow it under Orders & returns.`); formElement.reset(); setOpen(false); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit this request."); }
    finally { setBusy(false); }
  }
  return <div className="mt-3">{!open ? <button onClick={() => setOpen(true)} className="text-xs underline underline-offset-4">Report a delivery issue</button> : <form onSubmit={submit} className="mt-3 grid max-w-lg gap-3 border border-border bg-ivory p-4">
    <label className="grid gap-1 text-xs">Reason<select name="reason" required className="border border-border bg-surface px-3 py-2 text-sm"><option value="DAMAGED_DELIVERY">Damaged delivery</option><option value="WRONG_ITEM">Wrong item</option><option value="MISSING_ITEM">Missing item</option><option value="DESCRIPTION_MISMATCH">Material description mismatch</option><option value="OTHER">Other</option></select></label>
    <label className="grid gap-1 text-xs">Describe what happened<textarea name="description" minLength={10} maxLength={3000} required className="min-h-24 border border-border bg-surface px-3 py-2 text-sm"/></label>
    <PhotoField label="Photos of the issue"/>
    <div className="flex gap-3"><button disabled={busy} className="bg-charcoal px-4 py-2 text-xs uppercase tracking-wider text-on-action">{busy ? "Sending…" : "Submit request"}</button><button type="button" onClick={() => setOpen(false)} className="border border-border px-4 py-2 text-xs uppercase tracking-wider">Cancel</button></div>
  </form>}<p role="status" className="mt-2 text-xs text-muted">{message}</p></div>;
}
