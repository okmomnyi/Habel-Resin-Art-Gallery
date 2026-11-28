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
    <div className="flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="newsletter-email">Email address</label><input id="newsletter-email" name="email" type="email" required maxLength={254} placeholder="Your email address" className="h-12 min-w-0 flex-1 border border-[#d8d3c9] bg-transparent px-4 text-sm outline-none placeholder:text-[#99968e] focus:border-[#789a94]"/><button disabled={busy} type="submit" className="h-12 bg-[#252923] px-6 text-[10px] uppercase tracking-[0.13em] text-white hover:bg-[#41463e] disabled:opacity-50">{busy ? "Saving…" : "Subscribe"}</button></div>
    <label className="flex items-start gap-2 text-[10px] leading-5 text-[#77766f]"><input type="checkbox" name="consent" value="true" required className="mt-1 accent-[#252923]"/>I agree to receive occasional marketing emails. I can unsubscribe at any time.</label>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}{message && <p role="status" className="text-xs text-[#55756e]">{message}</p>}
  </form>;
}
