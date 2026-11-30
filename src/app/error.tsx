"use client";

import Link from "next/link";

export function PageLoadError({ retry }: { retry: () => void }) {
  return <section className="flex min-h-[70vh] items-center justify-center bg-ivory px-6 py-16 text-charcoal">
    <div className="max-w-lg text-center">
      <p className="text-[10px] uppercase tracking-[0.22em] text-sage">Habel Accessories · Original art</p>
      <h1 className="mt-8 font-serif text-4xl">We couldn’t load this page</h1>
      <p className="mt-4 text-sm leading-6 text-muted">Something went wrong on our side. Please try again, or return to the homepage.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={retry} className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action">Try again</button>
        <Link href="/" className="border border-border px-5 py-3 text-xs uppercase tracking-[0.12em]">Go to homepage</Link>
      </div>
    </div>
  </section>;
}

export default function AppError({ retry }: { retry: () => void }) {
  return <main><PageLoadError retry={retry}/></main>;
}
