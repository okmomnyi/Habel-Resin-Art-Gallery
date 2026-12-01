"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { PasswordField } from "./PasswordField";

export function SocialAccountForm({ email, linked, existing, next }: { email: string; linked: boolean; existing: boolean; next: string }) {
  const [action, setAction] = useState(linked ? "continue" : existing ? "link" : "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/social/complete", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(action === "link" ? { action, email: fields.get("email"), password: fields.get("password") } : { action }) });
      const result = await response.json();
      if (!response.ok || !result.data?.signedIn) throw new Error(result.error?.message || "Could not complete sign-in.");
      window.location.replace(next);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete sign-in."); }
    finally { setBusy(false); }
  }
  return <form className="mt-4 space-y-4" onSubmit={submit}><p className="text-sm">Verified provider email: <strong>{email}</strong></p>
    {!linked && !existing && <fieldset className="grid gap-2 text-sm"><legend className="mb-2 font-semibold">Have you shopped with us before?</legend>
      <label><input type="radio" name="choice" checked={action === "link"} onChange={() => setAction("link")}/> Link my existing shop account</label>
      <label><input type="radio" name="choice" checked={action === "create"} onChange={() => setAction("create")}/> Create a new customer account</label>
      <p className="text-muted">If Apple hid your email, link with your original shop email and password to keep your orders.</p></fieldset>}
    {action === "link" && <><p className="text-sm">Confirm your verified shop account once. Your password and orders will stay the same.</p>
      <label className="block text-sm font-semibold">Shop email<input name="email" type="email" autoComplete="username" required maxLength={254} defaultValue={existing ? email : ""}
        readOnly={existing} className="mt-2 block h-12 w-full border border-frame bg-surface px-3"/></label>
      <PasswordField name="password" label="Current shop password" autoComplete="current-password" minLength={1}/>
      <Link href="/auth/forgot-password" className="gallery-link text-sm">Forgot shop password?</Link></>}
    {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
    <button disabled={busy || !action} className="gallery-button w-full">{busy ? "Signing in…" : action === "link" ? "Link account and sign in" : action === "create" ? "Create customer account" : action === "continue" ? "Sign in to my account" : "Choose an option to continue"}</button>
  </form>;
}
