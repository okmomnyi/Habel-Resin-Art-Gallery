"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Mode = "register" | "login" | "forgot" | "reset" | "verify";

const config: Record<Mode, { title: string; description: string; endpoint: string; button: string }> = {
  register: { title: "Create your account", description: "Your account keeps your orders and delivery details together.", endpoint: "/api/auth/register", button: "Create account" },
  login: { title: "Welcome back", description: "Sign in to view your account and continue to checkout.", endpoint: "/api/auth/login", button: "Sign in" },
  forgot: { title: "Reset your password", description: "We’ll email a secure reset link if an account matches.", endpoint: "/api/auth/password/reset-request", button: "Send reset link" },
  reset: { title: "Choose a new password", description: "Use at least 12 characters.", endpoint: "/api/auth/password/reset", button: "Update password" },
  verify: { title: "Verify your email", description: "Confirm the link from your inbox to activate your account.", endpoint: "/api/auth/verify-email", button: "Verify email" },
};

export function AuthCard({ mode, token = "" }: { mode: Mode; token?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = config[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const payload: Record<string, string> = {};
    for (const key of ["name", "email", "password"]) {
      const value = form.get(key);
      if (typeof value === "string" && value.length) payload[key] = value;
    }
    if (mode === "reset" || mode === "verify") payload.token = token || String(form.get("token") ?? "");
    try {
      const response = await fetch(current.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { data?: { requiresSecondFactor?: boolean }; message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || "Please check your details and try again.");
      if (mode === "login" && result.data?.requiresSecondFactor) {
        router.replace("/admin/mfa");
      } else if (mode === "login") {
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\") ? requestedNext : "/account";
        router.replace(next);
      } else if (mode === "reset") {
        setMessage("Your password has been updated. You can now sign in.");
      } else if (mode === "verify") {
        setMessage("Your email is verified. You can sign in now.");
      } else {
        setMessage(result.message || "If the details are valid, check your email for next steps.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="w-full max-w-md border border-border bg-white p-7 sm:p-10">
      <p className="text-[10px] uppercase tracking-[0.22em] text-sage">Atelier · Customer account</p>
      <h1 className="mt-4 font-serif text-4xl">{current.title}</h1>
      <p className="mt-3 text-sm leading-6 text-muted">{current.description}</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        {mode === "register" && <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={100} />}
        {(mode === "register" || mode === "login" || mode === "forgot") && <Field label="Email address" name="email" type="email" autoComplete="email" required maxLength={254} />}
        {(mode === "register" || mode === "login" || mode === "reset") && <Field label="Password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 12} maxLength={128} />}
        {(mode === "verify" || mode === "reset") && !token && <Field label="Secure link token" name="token" required minLength={32} maxLength={128} />}
        {(mode === "verify" || mode === "reset") && token && <p className="text-xs text-muted">A secure link is ready. Confirm below to continue.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="text-sm leading-6 text-charcoal">{message}</p>}
        <button disabled={busy} className="w-full bg-charcoal px-5 py-3.5 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#41463e] disabled:opacity-60">{busy ? "Please wait…" : current.button}</button>
      </form>
    </section>
  );
}

function Field(props: { label: string; name: string; type?: string; autoComplete?: string; required?: boolean; minLength?: number; maxLength?: number }) {
  const { label, name, ...inputProps } = props;
  return <label className="block text-xs text-charcoal">{label}<input {...inputProps} name={name} className="mt-2 h-12 w-full border border-border bg-white px-3 text-sm outline-none transition-colors focus:border-sage" /></label>;
}
