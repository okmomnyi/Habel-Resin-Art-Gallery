"use client";

import { FormEvent, useState } from "react";

export function ReturnRequestForm({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const formElement = event.currentTarget; const form = new FormData(formElement);
    try {
      const response = await fetch(`/api/orders/${orderId}/returns`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId, reason: form.get("reason"), description: form.get("description") }) });
      const result = await response.json(); if (!response.ok) throw new Error(result?.error?.message ?? "Could not submit this request.");
      setMessage("Your request has been submitted for review."); formElement.reset(); setOpen(false);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit this request."); }
    finally { setBusy(false); }
  }
  return <div className="mt-3">{!open ? <button onClick={() => setOpen(true)} className="text-xs underline underline-offset-4">Report a delivery issue</button> : <form onSubmit={submit} className="mt-3 grid max-w-lg gap-3 border border-border bg-ivory p-4">
    <label className="grid gap-1 text-xs">Reason<select name="reason" required className="border border-border bg-surface px-3 py-2 text-sm"><option value="DAMAGED_DELIVERY">Damaged delivery</option><option value="WRONG_ITEM">Wrong item</option><option value="MISSING_ITEM">Missing item</option><option value="DESCRIPTION_MISMATCH">Material description mismatch</option><option value="OTHER">Other</option></select></label>
    <label className="grid gap-1 text-xs">Describe what happened<textarea name="description" minLength={10} maxLength={3000} required className="min-h-24 border border-border bg-surface px-3 py-2 text-sm"/></label>
    <p className="text-xs text-muted">Photo evidence is not available until private image storage is configured. Please include details in your description.</p>
    <div className="flex gap-3"><button disabled={busy} className="bg-charcoal px-4 py-2 text-xs uppercase tracking-wider text-on-action">{busy ? "Sending…" : "Submit request"}</button><button type="button" onClick={() => setOpen(false)} className="border border-border px-4 py-2 text-xs uppercase tracking-wider">Cancel</button></div>
  </form>}<p role="status" className="mt-2 text-xs text-muted">{message}</p></div>;
}
