"use client";

import { useState, type FormEvent } from "react";

type Result = { data?: { accepted: boolean; providerSync: "sent" | "pending" | "not_configured" | "already_subscribed" }; error?: { message?: string } };

export function NewsletterForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/newsletter", { method: "POST", body: new FormData(event.currentTarget) });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.error?.message || "We could not save your subscription.");
      const state = result.data?.providerSync;
      if (state === "not_configured" || state === "pending") setMessage("Your consent has been recorded, but newsletter delivery is not active yet. Please check back later.");
      else if (state === "already_subscribed") setMessage("You are already subscribed to studio notes.");
      else setMessage("Thank you for subscribing to studio notes.");
      event.currentTarget.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="flex flex-col gap-3">
    <div className="flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="newsletter-email">Email address</label><input id="newsletter-email" name="email" type="email" required maxLength={254} placeholder="Your email address" className="min-h-12 min-w-0 flex-1 border border-gallery-secondary bg-surface px-4 text-base placeholder:text-gallery-secondary"/><button disabled={busy} type="submit" className="gallery-button">{busy ? "Saving…" : "Subscribe"}</button></div>
    <label className="flex items-start gap-2 text-sm leading-6 text-gallery-copy"><input type="checkbox" name="consent" value="true" required className="mt-1.5 size-4 shrink-0 accent-gallery-green"/>I agree to receive occasional marketing emails. I can unsubscribe at any time.</label>
    {error && <p role="alert" className="text-sm text-status-error">{error}</p>}{message && <p role="status" className="text-sm text-gallery-green">{message}</p>}
  </form>;
}
