import Link from "next/link";

export default function NotFoundPage() {
  return <main className="flex min-h-screen items-center justify-center bg-ivory px-6 py-16 text-charcoal">
    <div className="max-w-lg text-center">
      <p className="text-[10px] uppercase tracking-[0.22em] text-sage">Habel Resin Art Gallery · Original art</p>
      <p className="mt-8 font-serif text-7xl" aria-hidden="true">404</p>
      <h1 className="mt-3 font-serif text-4xl">This page isn’t here</h1>
      <p className="mt-4 text-sm leading-6 text-muted">The link may have changed, or the page may no longer be available.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action">Go to homepage</Link>
        <Link href="/shop" className="border border-border px-5 py-3 text-xs uppercase tracking-[0.12em]">Browse artwork</Link>
      </div>
    </div>
  </main>;
}
