"use client";

import { ClerkFailed, ClerkLoading, ClerkProvider, SignIn, useClerk, useSession } from "@clerk/react";
import { useState } from "react";

function SocialPrompt({ next }: { next: string }) {
  const clerk = useClerk(), { isLoaded, session } = useSession();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [ticketReady, setTicketReady] = useState(false);
  const entry = `/auth/social?next=${encodeURIComponent(next)}`, finish = `/auth/social/account?next=${encodeURIComponent(next)}`;
  if (!isLoaded) return null;
  if (!session || session.currentTask) return <SignIn routing="hash" withSignUp forceRedirectUrl={entry} signUpForceRedirectUrl={entry}/>;
  async function finishSignIn() {
    setBusy(true); setError("");
    try {
      if (!ticketReady) {
        const token = await session?.getToken();
        if (!token) throw new Error("Your provider session expired. Choose another account to start again.");
        const response = await fetch("/api/auth/social/verify", { method: "POST", headers: { authorization: `Bearer ${token}` } });
        const result = await response.json();
        if (!response.ok || !result.data?.verified) throw new Error(result.error?.message || "Could not verify this social sign-in.");
        setTicketReady(true);
      }
      // End Clerk's temporary session before displaying a local password form.
      await clerk.signOut({ redirectUrl: finish });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not finish social sign-in."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4 rounded border border-border bg-surface p-5"><p>Continue as <strong>{session.user.primaryEmailAddress?.emailAddress}</strong></p>
    <button className="gallery-button w-full" disabled={busy} onClick={finishSignIn}>{busy ? "Verifying…" : "Continue to shop account"}</button>
    <button className="gallery-link" disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try { await clerk.signOut({ redirectUrl: entry }); }
      catch { setError("Could not switch accounts. Please try again."); } finally { setBusy(false); }
    }}>Use a different Google or Apple account</button>
    {error && <p role="alert" className="text-sm text-status-error">{error}</p>}</div>;
}

export function ClerkSocialSignIn({ publishableKey, next }: { publishableKey: string; next: string }) {
  return <ClerkProvider publishableKey={publishableKey}>
    <ClerkLoading><p role="status">Loading sign-in options…</p></ClerkLoading>
    <ClerkFailed><p role="alert">Google and Apple sign-in could not load. The shop password option is still available.</p></ClerkFailed>
    <SocialPrompt next={next}/>
  </ClerkProvider>;
}
