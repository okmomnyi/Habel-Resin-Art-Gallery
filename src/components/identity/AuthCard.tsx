"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { rateLimitRetryMessage } from "@/modules/identity/rate-limit-message";
import { PasswordField } from "./PasswordField";

type Mode = "register" | "login" | "forgot" | "reset";
type RegistrationOutcome = { status: "created" | "already_registered" | "verification_resent"; emailDelivery: "sent" | "failed" | "unavailable" | "not_attempted" };

const config: Record<Mode, { title: string; description: string; endpoint: string; button: string }> = {
  register: { title: "Create your account", description: "Your account keeps your orders and delivery details together.", endpoint: "/api/auth/register", button: "Create account" },
  login: { title: "Welcome back", description: "Sign in to view your account and continue to checkout.", endpoint: "/api/auth/login", button: "Sign in" },
  forgot: { title: "Reset your password", description: "We’ll email a secure reset link if an account matches.", endpoint: "/api/auth/password/reset-request", button: "Send reset link" },
  reset: { title: "Choose a new password", description: "Use at least 12 characters.", endpoint: "/api/auth/password/reset", button: "Update password" },
};

export function AuthCard({ mode, token = "", socialHref }: { mode: Mode; token?: string; socialHref?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registrationOutcome, setRegistrationOutcome] = useState<RegistrationOutcome | null>(null);
  const current = config[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const payload: Record<string, string> = {};
    for (const key of ["name", "email", "password", ...(mode === "register" ? ["confirmPassword"] : [])]) {
      const value = form.get(key);
      if (typeof value === "string" && value.length) payload[key] = value;
    }
    if (mode === "register" && payload.password !== payload.confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    if (mode === "reset") payload.token = token || String(form.get("token") ?? "");
    setBusy(true);
    try {
      const response = await fetch(current.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { data?: { requiresSecondFactor?: boolean } & Partial<RegistrationOutcome>; message?: string; error?: { message?: string } };
      if (!response.ok) {
        if (response.status === 429) throw new Error(rateLimitRetryMessage(response.headers.get("retry-after")));
        throw new Error(result.error?.message || "Please check your details and try again.");
      }
      if (mode === "login" && result.data?.requiresSecondFactor) {
        router.replace("/admin/mfa");
      } else if (mode === "login") {
        const requestedNext = new URLSearchParams(window.location.search).get("next");
        const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\") ? requestedNext : "/account";
        router.replace(next);
      } else if (mode === "reset") {
        setMessage("Your password has been updated. You can now sign in.");
      } else if (mode === "register") {
        const outcome = result.data;
        if (outcome?.status && outcome.emailDelivery) {
          setRegistrationOutcome({ status: outcome.status, emailDelivery: outcome.emailDelivery });
          setMessage(result.message || "Signup completed.");
        } else {
          setError("We couldn’t confirm the signup result. Please try again or use the sign-in page to check your account.");
        }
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
    <section className="w-full max-w-md border border-border bg-surface p-7 sm:p-10">
      <p className="gallery-kicker">Habel Accessories · Customer account</p>
      <h1 className="mt-4 font-serif text-4xl font-semibold">{current.title}</h1>
      <p className="mt-3 leading-7 text-gallery-copy">{current.description}</p>
      {socialHref && <div className="mt-6"><Link href={socialHref} prefetch={false} className="gallery-button-outline w-full">Continue with Google or Apple</Link>
        <p className="mt-4 text-sm text-muted">Or use your existing shop email and password below.</p></div>}
      {mode === "register" && registrationOutcome ? <div role="status" className="mt-8 space-y-5 border border-border bg-ivory p-5">
        <p className="leading-7 text-gallery-copy">{message}</p>
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/auth/login" className="gallery-link">Sign in</Link>
          {registrationOutcome.status === "already_registered" && <Link href="/auth/forgot-password" className="gallery-link">Reset password</Link>}
          {(registrationOutcome.status === "created" || registrationOutcome.status === "verification_resent") && registrationOutcome.emailDelivery !== "sent" && <Link href="/account?section=profile#verification" className="gallery-link">Open profile to resend email</Link>}
        </div>
      </div> : <form method="post" onSubmit={submit} className="mt-8 space-y-5">
        {mode === "register" && <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={100} />}
        {(mode === "register" || mode === "login" || mode === "forgot") && <Field label="Email address" name="email" type="email" autoComplete="email" required maxLength={254} />}
        {(mode === "register" || mode === "login" || mode === "reset") && <PasswordField label="Password" name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12}/>}
        {mode === "register" && <PasswordField label="Confirm password" name="confirmPassword" autoComplete="new-password" minLength={12}/>}
        {mode === "reset" && !token && <Field label="Secure link token" name="token" required minLength={32} maxLength={128} />}
        {mode === "reset" && token && <p className="text-xs text-muted">A secure link is ready. Confirm below to continue.</p>}
        {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
        {mode === "register" && error && <p className="text-sm"><Link href="/auth/login" className="gallery-link">Sign in</Link><span aria-hidden="true"> · </span><Link href="/auth/forgot-password" className="gallery-link">Reset password</Link></p>}
        {message && <p role="status" className="text-sm leading-6 text-charcoal">{message}</p>}
        <button disabled={busy} className="gallery-button w-full">{busy ? "Please wait…" : current.button}</button>
      </form>}
    </section>
  );
}

function Field(props: { label: string; name: string; type?: string; autoComplete?: string; required?: boolean; minLength?: number; maxLength?: number }) {
  const { label, name, ...inputProps } = props;
  return <label className="block text-sm font-semibold text-charcoal">{label}<input {...inputProps} name={name} className="mt-2 block h-12 w-full border border-frame bg-surface px-3 text-base font-normal" /></label>;
}
