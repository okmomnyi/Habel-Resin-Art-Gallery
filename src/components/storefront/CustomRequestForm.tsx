"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { PhotoField } from "@/components/CustomerPhotos";

export function CustomRequestForm() {
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); const formElement = event.currentTarget; const form = new FormData(formElement);
    setTracking("");
    for (const key of ["budgetMin", "budgetMax"]) if (!String(form.get(key) ?? "").trim()) form.delete(key);
    try { const response = await fetch("/api/custom-requests", { method: "POST", body: form }); const result = await response.json(); if (!response.ok || !result.data?.trackingNumber) throw new Error(result?.error?.message ?? "Could not confirm your request. Check your account before submitting again."); setTracking(result.data.trackingNumber); setMessage(`Request received: ${result.data.trackingNumber}. ${result.data.emailDelivery === "sent" ? "We emailed you a confirmation." : "Your confirmation email is queued."}`); formElement.reset(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit your request."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-4 border border-border bg-surface p-5 md:p-7">
    <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-xs">Artwork type<input name="artworkType" required maxLength={100} placeholder="Resin wall art" className="border border-border px-3 py-2 text-sm"/></label><label className="grid gap-1.5 text-xs">Preferred dimensions<input name="preferredDimensions" maxLength={200} placeholder="Approx. 60 × 90 cm" className="border border-border px-3 py-2 text-sm"/></label></div>
    <label className="grid gap-1.5 text-xs">Tell us about the piece<textarea name="description" required minLength={15} maxLength={5000} className="min-h-32 border border-border px-3 py-2 text-sm"/></label>
    <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-xs">Colours or palette<input name="preferredColours" maxLength={300} className="border border-border px-3 py-2 text-sm"/></label><label className="grid gap-1.5 text-xs">Delivery location<input name="deliveryLocation" required maxLength={300} placeholder="Town and county" className="border border-border px-3 py-2 text-sm"/></label></div>
    <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-xs">Budget from (KES)<input name="budgetMin" inputMode="decimal" pattern="(0|[1-9][0-9]{0,9})([.][0-9]{1,2})?" className="border border-border px-3 py-2 text-sm"/></label><label className="grid gap-1.5 text-xs">Budget up to (KES)<input name="budgetMax" inputMode="decimal" pattern="(0|[1-9][0-9]{0,9})([.][0-9]{1,2})?" className="border border-border px-3 py-2 text-sm"/></label></div>
    <label className="grid gap-1.5 text-xs">Additional notes<textarea name="additionalNotes" maxLength={2000} className="min-h-20 border border-border px-3 py-2 text-sm"/></label>
    <PhotoField label="Reference photos"/><button disabled={busy} className="w-fit bg-charcoal px-6 py-3 text-xs uppercase tracking-[0.13em] text-on-action disabled:opacity-50">{busy ? "Sending…" : "Send custom request"}</button><p role="status" className="min-h-5 text-sm text-muted">{message}</p>
    {tracking && <Link className="gallery-link text-sm" href={`/account?section=commissions&tracking=${encodeURIComponent(tracking)}`}>Track this request</Link>}
  </form>;
}
