"use client";

import { useState, type FormEvent } from "react";

export function PrivacyRequestForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/privacy/requests", { method: "POST", body: data });
      const result = await response.json() as { data?: { accepted: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.accepted) throw new Error(result.error?.message || "We could not record your request.");
      setMessage("Your privacy request has been recorded. The studio will follow up using the email address you provided.");
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
    <label className="text-xs">Email address<input name="email" type="email" required maxLength={254} autoComplete="email" className="mt-2 h-11 w-full border border-border bg-white px-3 text-sm outline-none focus:border-sage"/></label>
    <label className="text-xs">Request type<select name="requestType" required className="mt-2 h-11 w-full border border-border bg-white px-3 text-sm outline-none focus:border-sage"><option value="">Choose one</option><option value="ACCESS">Access my data</option><option value="CORRECTION">Correct my data</option><option value="DELETION">Delete my data</option><option value="PORTABILITY">Export my data</option><option value="OBJECTION">Object to processing</option><option value="OTHER">Other</option></select></label>
    <label className="text-xs sm:col-span-2">Details<textarea name="description" maxLength={2000} rows={4} className="mt-2 w-full border border-border bg-white p-3 text-sm outline-none focus:border-sage"/></label>
    <button disabled={busy} className="min-h-11 bg-charcoal px-5 text-xs uppercase tracking-[0.12em] text-white disabled:opacity-50 sm:col-span-2">{busy ? "Submitting…" : "Submit privacy request"}</button>
    {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}{message && <p role="status" className="text-sm text-sage sm:col-span-2">{message}</p>}
  </form>;
}
