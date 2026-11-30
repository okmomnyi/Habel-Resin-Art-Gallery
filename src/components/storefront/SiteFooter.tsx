import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { brandName } from "@/lib/brand";
import { GalleryHomeLink } from "./GalleryHomeLink";

const links = [
  ["Shop artwork", "/shop"],
  ["Custom artwork", "/custom-artwork"],
  ["Our story", "/our-story"],
  ["Contact", "/contact"],
  ["Shipping", "/shipping"],
  ["Returns", "/returns"],
  ["Privacy", "/privacy"],
  ["Terms", "/terms"],
  ["Cookie settings", "/privacy#cookies"],
] as const;

export function SiteFooter() {
  return (
    <footer className="bg-masthead text-white underline-offset-4 [&_a:hover]:underline [&_a:focus-visible]:underline">
      <div className="mx-auto grid max-w-[1440px] items-center gap-x-8 px-4 py-2 sm:px-8 md:grid-cols-[auto_minmax(0,1fr)] lg:px-16">
        <div className="flex flex-wrap items-center justify-between gap-x-3 md:flex-col md:items-start">
          <GalleryHomeLink className="inline-flex min-h-8 items-center gap-2 font-serif text-xl font-semibold pointer-coarse:min-h-11"><BrandMark className="size-6"/>{brandName}</GalleryHomeLink>
          <small className="text-xs text-gold">© {new Date().getFullYear()} · Kenya</small>
        </div>
        <nav aria-label="Footer" className="border-t border-white/25 pt-1 md:border-0 md:pt-0">
          <ul className="flex flex-wrap items-center gap-x-3 md:justify-end md:gap-x-4">
            {links.map(([label, href]) => <li key={href}>
              <Link href={href} className="inline-flex min-h-8 items-center text-[0.8125rem] leading-5 pointer-coarse:min-h-11 pointer-coarse:min-w-11">{label}</Link>
            </li>)}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
