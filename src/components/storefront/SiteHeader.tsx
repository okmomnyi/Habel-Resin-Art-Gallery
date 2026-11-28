"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartLink } from "./CartState";

const links = [
  ["Shop", "/shop"],
  ["Collections", "/collections"],
  ["Custom artwork", "/custom-artwork"],
  ["Our story", "/our-story"],
  ["Contact", "/contact"],
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  return (
      <header className="relative z-20 border-b border-border bg-ivory">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3 sm:px-8 lg:px-12 lg:py-4 xl:px-16">
          <Link href="/" className="shrink-0 text-charcoal" aria-label="Habel Resin Art Gallery home">
            <span className="block font-serif text-4xl leading-none font-semibold">Habel</span>
            <span className="gallery-label block text-gallery-green">Resin Art Gallery</span>
          </Link>
          <nav className="hidden items-center gap-5 lg:flex xl:gap-8" aria-label="Main navigation">
            {links.map(([label, href]) => <Link key={label} href={href} className="py-2 text-base font-semibold text-charcoal underline-offset-4 hover:underline">{label}</Link>)}
          </nav>
          <div className="flex items-center gap-3 text-[0.9375rem] font-semibold text-gallery-green sm:gap-5">
            <Link href="/search" aria-label="Search artwork" className="hidden underline-offset-4 hover:underline sm:block">Search</Link>
            <Link href="/account" className="hidden underline-offset-4 hover:underline sm:block">Account</Link>
            <CartLink />
            <details key={pathname} className="relative lg:hidden">
              <summary className="flex size-11 cursor-pointer list-none items-center justify-center" aria-label="Navigation menu"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 stroke-current" fill="none" strokeWidth="1.7"><path d="M3 7h18M3 12h18M3 17h18"/></svg></summary>
              <nav className="absolute right-0 top-full flex w-64 flex-col divide-y divide-border border border-border bg-ivory px-5 py-2 text-base shadow-sm" aria-label="Mobile navigation"><Link href="/search" className="py-3">Search artwork</Link>{links.map(([label, href]) => <Link key={label} href={href} className="py-3">{label}</Link>)}<Link href="/account" className="py-3">Account</Link></nav>
            </details>
          </div>
        </div>
      </header>
  );
}
