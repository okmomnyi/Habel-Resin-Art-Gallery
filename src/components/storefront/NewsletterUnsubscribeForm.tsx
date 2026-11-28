"use client";

import { useState } from "react";

export function NewsletterUnsubscribeForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function unsubscribe() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/newsletter/unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      const result = await response.json() as { data?: { unsubscribed: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.unsubscribed) throw new Error(result.error?.message || "We could not update your preference.");
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="mt-8 border border-[#e5e0d7] bg-white p-6 sm:p-8">
    {done ? <p role="status" className="text-sm text-[#55756e]">Your marketing consent has been withdrawn.</p> : <button disabled={busy || !token} onClick={() => void unsubscribe()} className="min-h-12 bg-[#252923] px-6 text-[10px] uppercase tracking-[0.14em] text-white disabled:opacity-50">{busy ? "Updating…" : token ? "Unsubscribe" : "Invalid link"}</button>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
  </section>;
}
