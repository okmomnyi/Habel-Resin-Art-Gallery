"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { GalleryIcon, type GalleryIconName } from "@/components/GalleryIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CartLink } from "./CartState";
import { GalleryHomeLink } from "./GalleryHomeLink";

const links = [
  ["Home", "/", "home"],
  ["Shop", "/shop", "shop"],
  ["Collections", "/collections", "collection"],
  ["Custom artwork", "/custom-artwork", "brush"],
  ["Our story", "/our-story", "story"],
  ["Contact", "/contact", "mail"],
] as const satisfies readonly (readonly [string, string, GalleryIconName])[];

export function SiteHeader() {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const current = (href: string) => pathname === href ? "page" : href !== "/" && pathname.startsWith(`${href}/`) ? "location" : undefined;
  function closeMenu() { if (menu.current) menu.current.open = false; }
  useEffect(() => {
    function dismissOutside(event: Event) {
      const details = menu.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
    }
    // On touch Safari a blur can have no related target before the link receives its click.
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, []);
  return <header className={`pointer-events-none sticky top-0 z-40 ${pathname === "/" ? "h-0" : "h-20 lg:h-24"}`}>
    <div className="gallery-nav pointer-events-auto absolute inset-x-2 top-3 mx-auto flex max-w-[56.25rem] items-center justify-between gap-1 rounded-full border px-2 py-1 sm:inset-x-5 sm:px-4 lg:top-5 lg:py-[5px] [&_svg]:size-4">
      <GalleryHomeLink onClick={closeMenu} className="flex min-h-11 min-w-0 items-center gap-2 rounded px-1 sm:shrink-0 sm:px-2" aria-label="Habel Resin Art Gallery home">
        <span aria-hidden="true" className="hidden size-8 shrink-0 place-items-center rounded-full border border-nav-gold/65 font-serif text-xl text-nav-gold min-[400px]:grid">H</span>
        <span className="min-w-0">
          <span className="block font-serif text-lg leading-5 font-semibold">Habel</span>
          <span className="block text-[0.8125rem] leading-4 font-semibold text-nav-gold">Resin Art Gallery</span>
        </span>
      </GalleryHomeLink>
      <nav className="hidden items-center gap-1 border-x border-white/15 px-4 lg:flex xl:gap-2" aria-label="Main navigation">
        {links.map(([label, href, icon]) => <Link key={href} href={href} aria-current={current(href)} className="nav-destination">
          <GalleryIcon name={icon} className="size-[1.125rem]"/>{label}
        </Link>)}
      </nav>
      <div className="flex items-center">
        <Link href="/search" aria-label="Search artwork" title="Search artwork" aria-current={current("/search")} className="nav-action"><GalleryIcon name="search"/></Link>
        <Link href="/account" aria-label="Account" title="Account" aria-current={current("/account")} className="nav-action"><GalleryIcon name="account"/></Link>
        <div className="hidden min-[440px]:block"><ThemeToggle iconOnly/></div>
        <CartLink current={pathname === "/cart"}/>
        <details suppressHydrationWarning ref={menu} key={pathname} className="relative lg:hidden" onKeyDown={e => {
          if (e.key === "Escape" && menu.current?.open) { closeMenu(); menu.current.querySelector("summary")?.focus(); }
        }}>
          <summary className="nav-action list-none [&::-webkit-details-marker]:hidden" aria-label="Navigation menu"><GalleryIcon name="menu"/></summary>
          <nav className="absolute top-full right-0 mt-3 max-h-[70dvh] w-60 overflow-y-auto rounded-2xl border border-white/15 bg-masthead p-3 shadow-lg" aria-label="Mobile navigation">
            {links.map(([label, href, icon]) => <Link key={href} href={href} aria-current={current(href)} onNavigate={closeMenu} className="flex min-h-11 items-center gap-3 rounded-lg px-3 font-semibold hover:bg-white/10 aria-[current]:text-nav-gold"><GalleryIcon name={icon}/>{label}</Link>)}
            <div className="mt-1 border-t border-white/15 pt-1 min-[440px]:hidden"><ThemeToggle/></div>
          </nav>
        </details>
      </div>
    </div>
  </header>;
}
