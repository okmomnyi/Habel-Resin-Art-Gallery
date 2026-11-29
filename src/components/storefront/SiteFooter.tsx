import Link from "next/link";
import { GalleryHomeLink } from "./GalleryHomeLink";

export function SiteFooter() {
  return (
    <footer className="bg-masthead text-white [&_a:hover]:underline">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-6 py-16 sm:px-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-16 lg:py-20">
        <div><GalleryHomeLink className="font-serif text-3xl font-semibold">Habel Resin Art Gallery</GalleryHomeLink><p className="mt-4 max-w-xs text-base leading-7">Original works shaped by colour, light and the quiet beauty of the handmade.</p></div>
        <div><h2 className="gallery-label text-gold">Explore</h2><ul className="mt-4 space-y-3"><li><Link href="/shop">All artwork</Link></li><li><Link href="/custom-artwork">Commission a piece</Link></li><li><Link href="/our-story">Our story</Link></li></ul></div>
        <div><h2 className="gallery-label text-gold">Care</h2><ul className="mt-4 space-y-3"><li><Link href="/shipping">Shipping & delivery</Link></li><li><Link href="/returns">Returns</Link></li><li><Link href="/privacy">Privacy</Link></li><li><Link href="/privacy#cookies">Cookie settings</Link></li><li><Link href="/terms">Terms</Link></li></ul></div>
        <div><h2 className="gallery-label text-gold">Say hello</h2><p className="mt-4 leading-7">Kenya</p><Link href="/contact" className="mt-3 inline-block underline underline-offset-4">Contact the studio</Link></div>
      </div>
      <div className="border-t border-white/25 px-6 py-5 text-center text-sm">© {new Date().getFullYear()} Habel Resin Art Gallery</div>
    </footer>
  );
}
