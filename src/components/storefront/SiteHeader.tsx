import Link from "next/link";
import { CartLink } from "./CartState";

const links = [
  ["Shop", "/shop"],
  ["Collections", "/shop"],
  ["Custom artwork", "/custom-artwork"],
  ["Our story", "/our-story"],
  ["Contact", "/contact"],
] as const;

export function SiteHeader() {
  return (
    <>
      <div className="bg-[#252923] px-4 py-2 text-center text-[10px] uppercase tracking-[0.17em] text-[#f5f1e9]">Discover original works from the studio</div>
      <header className="relative z-20 border-b border-[#e5e0d7] bg-[#f5f1e9]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" className="shrink-0 text-[11px] font-medium uppercase tracking-[0.24em] text-[#252923]" aria-label="Habel Resin Art Gallery home">
            <span className="block">Habel</span><span className="mt-1 block text-[8px] tracking-[0.31em] text-[#77766f]">RESIN ART GALLERY</span>
          </Link>
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Main navigation">
            {links.map(([label, href]) => <Link key={label} href={href} className="text-[11px] uppercase tracking-[0.11em] text-[#45483f] transition-colors hover:text-[#8d7450]">{label}</Link>)}
          </nav>
          <div className="flex items-center gap-5 text-[10px] uppercase tracking-[0.12em] text-[#45483f]">
            <Link href="/shop" aria-label="Search artwork" className="hidden sm:block">Search</Link>
            <Link href="/account" className="hidden sm:block">Account</Link>
            <CartLink />
            <details className="group relative lg:hidden">
              <summary className="list-none cursor-pointer p-1" aria-label="Open navigation menu"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" strokeWidth="1.4"><path d="M3 7h18M3 12h18M3 17h18"/></svg></summary>
              <nav className="absolute right-0 top-10 flex w-64 flex-col border border-[#e5e0d7] bg-[#f5f1e9] p-5 shadow-sm" aria-label="Mobile navigation"><Link href="/shop" className="border-b border-[#e5e0d7] py-3 text-xs uppercase tracking-[0.13em]">Search artwork</Link>{links.map(([label, href]) => <Link key={label} href={href} className="border-b border-[#e5e0d7] py-3 text-xs uppercase tracking-[0.13em]">{label}</Link>)}<Link href="/account" className="py-3 text-xs uppercase tracking-[0.13em]">Account</Link></nav>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}
