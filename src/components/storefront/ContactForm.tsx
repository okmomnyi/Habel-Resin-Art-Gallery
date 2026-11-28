"use client";

import { useState, type FormEvent } from "react";

export function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setError(""); setSent(false);
    try {
      const response = await fetch("/api/contact", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const result = await response.json() as { data?: { accepted?: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.accepted) throw new Error(result.error?.message || "Your message could not be sent. Please try again.");
      form.reset(); setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your message could not be sent. Please try again.");
    } finally { setBusy(false); }
  }
  const field = "mt-2 block w-full border border-frame bg-surface px-3 py-2.5 text-base font-normal text-charcoal";
  return <form onSubmit={submit} className="grid gap-5 text-base font-semibold" aria-label="Contact the studio">
    <label>Your name<input className={field} name="name" autoComplete="name" required maxLength={100}/></label>
    <label>Email address<input className={field} type="email" name="email" autoComplete="email" required maxLength={254}/></label>
    <label>Your message<textarea className={field} name="message" rows={5} required minLength={10} maxLength={3000} aria-describedby="message-hint"/></label>
    <p id="message-hint" className="text-sm font-normal text-gallery-secondary">Please leave out payment details. We’ll use your email to reply to this enquiry.</p>
    <button className="gallery-button justify-self-start" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
    {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
    {sent && <p role="status" className="text-gallery-green">Thank you. Your message has been sent to the studio.</p>}
  </form>;
}
