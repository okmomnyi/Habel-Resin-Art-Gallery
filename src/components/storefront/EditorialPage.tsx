import Link from "next/link";
import type { ReactNode } from "react";

export function EditorialPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return <article className="mx-auto min-h-[65vh] max-w-4xl px-5 pb-24 pt-12 sm:px-8 md:pt-20">
    <nav aria-label="Breadcrumb" className="mb-10 text-[9px] uppercase tracking-[0.15em] text-[#77766f]"><Link href="/">Home</Link><span className="mx-2">/</span>{title}</nav>
    <p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">{eyebrow}</p>
    <h1 className="mt-4 font-[family-name:var(--font-display)] text-5xl leading-[0.98] tracking-[-0.03em] text-[#252923] md:text-7xl">{title}</h1>
    <p className="mt-7 max-w-2xl text-base leading-7 text-[#64645e]">{intro}</p>
    <div className="prose-art mt-12 space-y-8 border-t border-[#e5e0d7] pt-10 text-sm leading-7 text-[#64645e]">{children}</div>
  </article>;
}

export function EditorialSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="font-[family-name:var(--font-display)] text-3xl text-[#252923]">{title}</h2><div className="mt-3 space-y-3">{children}</div></section>;
}
