import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="bg-[#252923] text-[#f5f1e9]">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-6 py-16 sm:px-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-16 lg:py-20">
        <div><Link href="/" className="text-[11px] uppercase tracking-[0.25em]">Habel Resin Art Gallery</Link><p className="mt-5 max-w-xs text-sm leading-7 text-white/65">Original works shaped by colour, light and the quiet beauty of the handmade.</p></div>
        <div><h2 className="text-[10px] uppercase tracking-[0.19em] text-[#b49a70]">Explore</h2><ul className="mt-5 space-y-3 text-sm text-white/75"><li><Link href="/shop">All artwork</Link></li><li><Link href="/custom-artwork">Commission a piece</Link></li><li><Link href="/our-story">Our story</Link></li></ul></div>
        <div><h2 className="text-[10px] uppercase tracking-[0.19em] text-[#b49a70]">Care</h2><ul className="mt-5 space-y-3 text-sm text-white/75"><li><Link href="/shipping">Shipping & delivery</Link></li><li><Link href="/returns">Returns</Link></li><li><Link href="/privacy">Privacy</Link></li><li><Link href="/terms">Terms</Link></li></ul></div>
        <div><h2 className="text-[10px] uppercase tracking-[0.19em] text-[#b49a70]">Say hello</h2><p className="mt-5 text-sm leading-7 text-white/75">Kenya<br/>Contact details to be added</p><p className="mt-4 text-xs text-white/50">Instagram · WhatsApp</p></div>
      </div>
      <div className="border-t border-white/15 px-6 py-5 text-center text-[9px] uppercase tracking-[0.15em] text-white/45">© {new Date().getFullYear()} Habel Resin Art Gallery</div>
    </footer>
  );
}
