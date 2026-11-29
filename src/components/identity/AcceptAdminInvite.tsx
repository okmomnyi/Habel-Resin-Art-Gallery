"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Invite = { email: string; account: "new" | "existing" };

export function AcceptAdminInvite() {
  const router = useRouter();
  const token = useRef("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    if (!token.current) {
      token.current = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
    }
    async function inspect() {
      if (!token.current) { setError("Open the personal invitation link from your email to continue."); return; }
      try {
        const response = await fetch("/api/auth/admin-invitations/inspect", {
          method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: token.current }), signal: controller.signal,
        });
        const result = await response.json() as { data?: Invite; error?: { message?: string } };
        if (!response.ok || !result.data) throw new Error(result.error?.message || "Could not read the invitation.");
        if (!controller.signal.aborted) setInvite(result.data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not read the invitation.");
      }
    }
    void inspect();
    return () => controller.abort();
  }, []);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invite) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (invite.account === "new" && fields.password !== fields.confirmPassword) { setError("Your passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/admin-invitations/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...fields, account: invite.account, token: token.current }) });
      const result = await response.json() as { data?: { requiresSecondFactor: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.requiresSecondFactor) throw new Error(result.error?.message || "Could not accept the invitation.");
      token.current = ""; form.reset(); router.replace("/admin/mfa");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not accept the invitation."); setBusy(false);
    }
  }

  const field = "mt-2 block h-12 w-full border border-frame bg-ivory px-3 font-normal";
  return <section className="border border-border bg-surface p-7 sm:p-9">
    <p className="gallery-kicker">Studio team</p><h1 className="mt-4 font-serif text-4xl font-semibold">Administrator invitation</h1>
    {invite ? <>
      <p className="mt-3 leading-6">Invitation for <strong className="wrap-anywhere">{invite.email}</strong>.</p>
      <p className="mt-3 text-sm leading-6 text-muted">{invite.account === "new" ? "Choose your administrator password, then connect an authenticator app." : "Confirm your current customer password to switch this account to administration. Your records stay linked to this email, existing sessions will be signed out, and you’ll use the admin area instead of the customer dashboard."}</p>
      <form method="post" onSubmit={accept} className="mt-6 space-y-4 text-sm font-semibold">
        {invite.account === "new" && <label className="block">Full name<input name="name" required autoComplete="name" minLength={2} maxLength={100} className={field}/></label>}
        <label className="block">{invite.account === "new" ? "New password (at least 16 characters)" : "Current password"}<input name="password" type="password" required autoComplete={invite.account === "new" ? "new-password" : "current-password"} minLength={invite.account === "new" ? 16 : 1} maxLength={128} className={field}/></label>
        {invite.account === "new" && <label className="block">Confirm password<input name="confirmPassword" type="password" required autoComplete="new-password" maxLength={128} className={field}/></label>}
        <button disabled={busy} className="gallery-button w-full">{busy ? "Accepting…" : "Accept and set up authenticator"}</button>
      </form>
    </> : !error && <p role="status" className="mt-4 text-sm">Checking invitation…</p>}
    {error && <p role="alert" className="mt-4 text-sm text-status-error">{error}</p>}
    <Link href="/auth/login" className="gallery-link mt-5 inline-block text-sm">Back to sign in</Link>
  </section>;
}
