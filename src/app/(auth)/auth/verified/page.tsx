import Link from "next/link";

export default function VerifiedPage() {
  return <section className="max-w-lg border border-border bg-surface p-9 text-center"><p className="text-[10px] uppercase tracking-[0.22em] text-sage">Account ready</p><h1 className="mt-4 font-serif text-4xl">Your account is active</h1><p className="mt-3 text-sm leading-6 text-muted">Your email address is confirmed. Sign in to continue to Habel Resin Art Gallery.</p><Link href="/auth/login" className="mt-7 inline-block bg-charcoal px-6 py-3 text-xs uppercase tracking-[0.14em] text-on-action">Sign in</Link></section>;
}
