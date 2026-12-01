"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function InboxAction({ endpoint, body, label }: { endpoint: string; body?: { scope: string; keys: string[] }; label: string }) {
  const router = useRouter(), [pending, start] = useTransition();
  const [error, setError] = useState("");
  return <div><button disabled={pending} className="min-h-11 rounded border border-frame px-3 text-sm font-semibold disabled:opacity-50" onClick={() => start(async () => {
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
      if (!response.ok) throw new Error((await response.json()).error?.message ?? "Could not save your change.");
      window.dispatchEvent(new Event("inbox-updated")); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save your change."); }
  })}>{pending ? "Saving…" : label}</button>{error && <p role="alert" className="mt-1 text-sm text-status-error">{error}</p>}</div>;
}
