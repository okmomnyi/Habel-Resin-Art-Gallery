"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function TeamInvitations({ pending }: { pending: { id: string; email: string; expiresAt: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function update(method: "POST" | "DELETE", input: { email: string } | { id: string }) {
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/admin/invitations", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json() as { message?: string; error?: { message?: string } };
      if (!response.ok || !result.message) throw new Error(result.error?.message || "Could not update the invitation.");
      setMessage(result.message); router.refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the invitation."); return false;
    } finally { setBusy(false); }
  }
  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await update("POST", { email: String(new FormData(form).get("email") ?? "") })) form.reset();
  }
  return <div className="mt-6 rounded-lg border border-border bg-surface p-5">
    <h2 className="font-serif text-2xl">Invite an administrator</h2>
    <form method="post" onSubmit={invite} className="mt-4 flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-auto text-sm font-semibold">Invitee’s email<input name="email" type="email" required maxLength={254} autoComplete="off" className="mt-2 block h-12 w-full border border-frame bg-ivory px-3 text-base font-normal"/></label>
      <button disabled={busy} className="gallery-button">Send invitation</button>
    </form>
    <p className="mt-3 text-sm text-muted">Links work once and expire in 24 hours. Sending another invitation to the same address replaces the previous link.</p>
    {message && <p role="status" className="mt-3 text-sm text-gallery-green">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-status-error">{error}</p>}
    <h3 className="mt-6 border-t border-border pt-4 font-semibold">Pending invitations</h3>
    {pending.length ? <ul className="mt-2 divide-y divide-border">{pending.map(invite => <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
      <div className="min-w-0"><p className="wrap-anywhere">{invite.email}</p><p className="text-muted">Expires <time dateTime={invite.expiresAt}>{invite.expiresAt.slice(0, 16).replace("T", " ")} UTC</time></p></div>
      <button disabled={busy} onClick={() => void update("DELETE", { id: invite.id })} aria-label={`Revoke invitation for ${invite.email}`} className="gallery-link">Revoke</button>
    </li>)}</ul> : <p className="mt-2 text-sm text-muted">No pending invitations.</p>}
  </div>;
}
