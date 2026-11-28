import Link from "next/link";
import type { ReactNode } from "react";

export function EditorialPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return <article className="mx-auto min-h-[65vh] max-w-5xl px-5 pt-8 pb-20 sm:px-8 md:pt-12">
    <nav aria-label="Breadcrumb" className="mb-6 text-sm font-medium text-gallery-secondary"><Link href="/" className="gallery-link">Home</Link><span aria-hidden="true" className="mx-2">/</span><span aria-current="page">{title}</span></nav>
    <header className="grid gap-5 border-y border-gallery-green/40 py-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-end md:gap-10 md:py-12">
      <div><p className="gallery-kicker">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-5xl leading-none font-semibold tracking-tight text-charcoal md:text-6xl">{title}</h1></div>
      <p className="max-w-[52ch] text-lg leading-relaxed text-gallery-copy md:text-xl">{intro}</p>
    </header>
    <div className="mt-8 space-y-10 text-base leading-7 text-gallery-copy md:mt-12 md:text-lg md:leading-8">{children}</div>
  </article>;
}

export function EditorialSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10">
    <h2 className="font-serif text-3xl leading-tight font-semibold text-charcoal">{title}</h2>
    <div className="min-w-0 space-y-4">{children}</div>
  </section>;
}
