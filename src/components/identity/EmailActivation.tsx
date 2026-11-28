"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type State = "activating" | "error";

export function EmailActivation() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);
  const requestInProgress = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>("activating");
  const [canRetry, setCanRetry] = useState(false);
  const [message, setMessage] = useState("We’re confirming your email address. This should only take a moment.");

  useEffect(() => {
    if (requestInProgress.current) return;

    if (!tokenRef.current) {
      const currentUrl = new URL(window.location.href);
      tokenRef.current = new URLSearchParams(currentUrl.hash.slice(1)).get("token")
        || currentUrl.searchParams.get("token");
      currentUrl.hash = "";
      currentUrl.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", `${currentUrl.pathname}${currentUrl.search}`);
    }

    if (!tokenRef.current) {
      setState("error");
      setCanRetry(false);
      setMessage(new URL(window.location.href).searchParams.get("status") === "invalid"
        ? "This activation link has expired or is invalid. Sign in to request a fresh link from your account."
        : "This activation link is incomplete. Open the activation button from your email again.");
      return;
    }

    requestInProgress.current = true;
    setState("activating");
    setMessage("We’re confirming your email address. This should only take a moment.");
    void fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: tokenRef.current }),
    }).then(async (response) => {
      if (!response.ok) throw new Error("activation-failed");
      router.replace("/auth/verified");
    }).catch(() => {
      requestInProgress.current = false;
      setState("error");
      setCanRetry(true);
      setMessage("This activation link has expired or was already used. Sign in to request a fresh link from your account.");
    });
  }, [attempt, router]);

  return <section className="w-full max-w-md border border-border bg-surface p-7 sm:p-10">
    <p className="gallery-kicker">Habel Resin Art Gallery · Customer account</p>
    <h1 className="mt-4 font-serif text-4xl font-semibold">{state === "activating" ? "Activating your account" : "We couldn’t activate this link"}</h1>
    <p role={state === "error" ? "alert" : "status"} aria-live="polite" className="mt-3 leading-7 text-gallery-copy">{message}</p>
    {state === "error" && canRetry && <button type="button" onClick={() => setAttempt((value) => value + 1)} className="gallery-button mt-6 w-full">Try again</button>}
    <p className="mt-6 text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/login">Sign in</Link><span aria-hidden="true"> · </span><Link className="underline underline-offset-4" href="/auth/register">Create an account</Link></p>
  </section>;
}
