"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";

type Status = { secondFactorVerified: boolean; needsEnrollment: boolean; passwordVerificationFresh: boolean };

export function AdminMfaPanel() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [secret, setSecret] = useState("");
  const [otpauth, setOtpauth] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/auth/admin/mfa/status", { cache: "no-store", signal: controller.signal });
        const result = await response.json() as { data?: Status; error?: { message?: string } };
        if (!response.ok || !result.data) throw new Error(result.error?.message || "Administrator verification session is unavailable.");
        if (!controller.signal.aborted) setStatus(result.data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load security status.");
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (status?.secondFactorVerified && !recoveryCodes) router.replace("/admin");
  }, [status, recoveryCodes, router]);

  async function perform(url: string, body?: unknown) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json() as { data?: Record<string, unknown>; message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || "Verification failed.");
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification failed.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function startEnrollment() {
    const result = await perform("/api/auth/admin/mfa/setup");
    if (!result) return;
    if (typeof result.data?.secret !== "string" || typeof result.data.otpauthUri !== "string" || !result.data.otpauthUri.startsWith("otpauth://totp/")) {
      setError("Could not read the authenticator setup. Please begin setup again.");
      return;
    }
    setSecret(result.data.secret);
    setOtpauth(result.data.otpauthUri);
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status) return;
    if (status.needsEnrollment) {
      const result = await perform("/api/auth/admin/mfa/confirm", { code });
      if (!result) return;
      const codes = result.data?.recoveryCodes;
      if (result.data?.enrolled !== true || !Array.isArray(codes) || !codes.length || !codes.every((value): value is string => typeof value === "string")) {
        setError("Could not read the enrollment confirmation. Sign in again to check your authenticator status.");
        return;
      }
      setRecoveryCodes(codes);
      setSecret(""); setOtpauth(""); setCode("");
      setAcknowledged(false);
      setMessage("Authenticator verified. Store your recovery codes now; they will not be shown again.");
      setStatus({ secondFactorVerified: true, needsEnrollment: false, passwordVerificationFresh: false });
      return;
    }
    const result = await perform("/api/auth/admin/mfa/challenge", { code });
    if (result?.data) router.replace("/admin");
  }

  return (
    <section className="w-full max-w-xl border border-border bg-surface p-7 sm:p-10">
      <p className="text-[10px] uppercase tracking-[0.22em] text-sage">Protected administration</p>
      <h1 className="mt-4 font-serif text-4xl">{status?.needsEnrollment ? "Set up your authenticator" : "Verify your sign-in"}</h1>
      <p className="mt-3 text-sm leading-6 text-muted">{status?.needsEnrollment
        ? "Connect an authenticator app to your administrator account. Keep this page private while the setup code is visible."
        : "Enter the current six-digit code from your authenticator, or one unused recovery code."}</p>

      {status?.needsEnrollment && !secret && <button onClick={() => void startEnrollment()} disabled={busy || !status.passwordVerificationFresh} className="mt-7 bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">{busy ? "Preparing…" : "Begin setup"}</button>}
      {status?.needsEnrollment && !status.passwordVerificationFresh && !secret && <p className="mt-4 text-sm text-muted">For security, sign in again before enrolling an authenticator.</p>}
      {status?.needsEnrollment && !status.passwordVerificationFresh && !secret && <Link href="/auth/login" className="mt-3 inline-block text-sm underline underline-offset-4">Sign in again</Link>}

      {secret && !recoveryCodes && <div className="mt-6 space-y-4 border border-border bg-ivory p-5">
        <p className="text-sm font-semibold">In your authenticator app, choose Add account, then Scan QR code.</p>
        <QRCodeSVG value={otpauth} size={256} marginSize={4} level="M" bgColor="#ffffff" fgColor="#000000" role="img" aria-label="Authenticator setup QR code" className="mx-auto block h-auto w-full max-w-64"/>
        <details className="text-sm"><summary className="cursor-pointer font-semibold">Can’t scan? Enter the setup key</summary>
          <p className="mt-2 text-gallery-copy">Choose a time-based key and enter:</p>
          <p className="mt-2 select-all break-all font-mono">{secret}</p>
        </details>
        <form onSubmit={submitCode} className="space-y-4">
          <label className="block text-xs">Enter the app’s six-digit code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-2 h-12 w-full border border-border bg-surface px-3 font-mono text-lg tracking-[0.3em]"/></label>
          <button disabled={busy || code.length !== 6} className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">Confirm and enable MFA</button>
        </form>
      </div>}

      {status && !status.needsEnrollment && !recoveryCodes && <form onSubmit={submitCode} className="mt-7 space-y-4">
        <label className="block text-xs">Authenticator or recovery code<input required minLength={6} maxLength={32} autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 32))} className="mt-2 h-12 w-full border border-border px-3 font-mono text-lg tracking-wider"/></label>
        <button disabled={busy || code.length < 6} className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">{busy ? "Verifying…" : "Verify and continue"}</button>
      </form>}

      {recoveryCodes && <div className="mt-6 border border-gold bg-ivory p-5">
        <h2 className="font-serif text-2xl">Recovery codes</h2>
        <p className="mt-2 text-xs leading-5">Each code works once. Save them in a secure password manager. Closing this page means they cannot be viewed again.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm">{recoveryCodes.map((recovery) => <code key={recovery} className="bg-surface px-2 py-1">{recovery}</code>)}</div>
        <button onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join("\n"))} className="mt-4 text-xs underline underline-offset-4">Copy recovery codes</button>
        <label className="mt-4 flex items-start gap-2 text-xs leading-5"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-1"/>I saved these codes somewhere secure.</label>
        <button disabled={!acknowledged} onClick={() => router.replace("/admin")} className="mt-4 bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">Continue to administration</button>
      </div>}

      {error && <p role="alert" className="mt-5 text-sm text-status-error">{error}</p>}
      {message && <p role="status" className="mt-5 text-sm text-sage">{message}</p>}
      <button onClick={() => void fetch("/api/auth/logout", { method: "POST" }).then(() => router.replace("/auth/login"))} className="mt-7 text-xs underline underline-offset-4">Sign out</button>
    </section>
  );
}
