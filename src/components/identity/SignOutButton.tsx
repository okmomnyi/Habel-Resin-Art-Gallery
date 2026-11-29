"use client";

import { useState } from "react";

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const result = await response.json() as { data?: { signedOut: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.signedOut) throw new Error(result.error?.message || "Could not sign out. Please try again.");
      window.location.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out."); setBusy(false);
    }
  }
  return <div className="text-right text-sm"><button disabled={busy} onClick={signOut} className="gallery-link min-h-11 disabled:opacity-50">{busy ? "Signing out…" : "Sign out"}</button>
    {error && <p role="alert" className="text-status-error">{error}</p>}
  </div>;
}
