"use client";

import { useState } from "react";

export function MarketingPreferences({ initialSubscribed, initialPending }: { initialSubscribed: boolean; initialPending: boolean }) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialPending ? "Your preference is saved; email-list sync is pending." : "");
  const asyncSave = async (next: boolean) => {
    if (next && !consent) { setMessage("Please check the consent box before subscribing."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/marketing-preferences", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscribed: next }) });
      const result = await response.json() as { data?: { subscribed: boolean; providerSync: string }; error?: { message?: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message || "Could not update your preference.");
      setSubscribed(result.data.subscribed);
      setConsent(false);
      setMessage(result.data.providerSync === "pending" || result.data.providerSync === "not_configured" ? "Your preference is saved. The email list may take time to sync." : "Your preference has been saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update your preference."); }
    finally { setBusy(false); }
  };
  return <section className="rounded-lg border border-border bg-surface p-5 sm:p-6"><h2 className="font-serif text-2xl font-semibold">Email preferences</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Choose whether to receive occasional studio notes and new collection announcements. This is separate from essential account and order emails.</p>
    <p className="mt-4 text-xs uppercase tracking-wider text-sage">Current status: {subscribed ? "Subscribed" : "Not subscribed"}</p>
    {subscribed ? <button disabled={busy} onClick={() => void asyncSave(false)} className="mt-4 border border-border px-4 py-2 text-xs uppercase tracking-wider disabled:opacity-50">{busy ? "Saving…" : "Unsubscribe"}</button> : <div className="mt-4 space-y-3"><label className="flex items-start gap-2 text-xs leading-5"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 accent-charcoal"/><span>I agree to receive marketing emails from the studio. I can unsubscribe at any time.</span></label><button disabled={busy || !consent} onClick={() => void asyncSave(true)} className="bg-charcoal px-4 py-2 text-xs uppercase tracking-wider text-on-action disabled:opacity-50">{busy ? "Saving…" : "Subscribe"}</button></div>}
    <p role="status" className="mt-3 min-h-5 text-xs text-muted">{message}</p>
  </section>;
}
