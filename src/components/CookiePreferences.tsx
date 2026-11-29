"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { readCookieChoice, saveCookieChoice, type CookieChoice } from "@/lib/cookie-preferences";

function subscribe(notify: () => void) {
  window.addEventListener("gallery-cookie-choice", notify);
  window.addEventListener("focus", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("gallery-cookie-choice", notify);
    window.removeEventListener("focus", notify);
    window.removeEventListener("pageshow", notify);
  };
}
const snapshot = () => readCookieChoice(document.cookie);
const serverSnapshot = () => undefined;

export function CookiePreferences({ settings = false }: { settings?: boolean }) {
  const pathname = usePathname();
  const choice = useSyncExternalStore<CookieChoice | null | undefined>(subscribe, snapshot, serverSnapshot);
  const [error, setError] = useState("");

  function choose(next: CookieChoice) {
    try {
      saveCookieChoice(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your cookie choice could not be saved.");
    }
  }
  if (!settings && (choice !== null || pathname === "/privacy")) return null;

  const controls = <div className="flex flex-wrap gap-2">
    {(["allow", "reject"] as const).map(value => <button key={value} type="button" onClick={() => choose(value)}
      aria-pressed={settings ? choice === value : undefined}
      className="min-h-11 rounded border border-gallery-secondary bg-surface px-3 text-sm font-semibold text-charcoal hover:bg-mat aria-pressed:bg-mat">
      {value === "allow" ? "Allow optional cookies" : "Reject optional cookies"}
    </button>)}
  </div>;
  const message = error && <p role="alert" className="text-sm text-status-error">{error}</p>;
  if (settings) return <div className="space-y-3">
    <p>Sign-in uses an essential session cookie, and your cart uses local storage. The optional theme cookie remembers light or dark mode between visits. Rejecting it removes that cookie; you can still switch themes for this visit.</p>
    <p className="text-sm text-gallery-secondary">We remember your cookie choice for one year. You can change it here at any time.</p>
    {controls}
    <p role="status" className="text-sm font-semibold">{choice === undefined ? "" : choice === "allow" ? "Optional cookies are allowed." : choice === "reject" ? "Optional cookies are rejected." : "No choice saved. Optional cookies are off."}</p>
    {message}
  </div>;
  return <aside aria-label="Cookie choices" className="pointer-events-none sticky bottom-0 z-50 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
    <div className="pointer-events-auto ml-auto max-h-[50dvh] max-w-lg space-y-3 overflow-y-auto rounded-lg border border-frame bg-surface p-4 text-charcoal shadow-lg">
      <p className="text-base font-semibold">Your cookie choices</p>
      <p className="text-sm leading-5 text-gallery-copy">Essential storage keeps sign-in and your cart working. Allow optional cookies to remember your theme between visits. <Link href="/privacy#cookies" className="gallery-link">Cookie settings</Link></p>
      {controls}{message}
    </div>
  </aside>;
}
