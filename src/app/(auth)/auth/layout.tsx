import Link from "next/link";
import Image from "next/image";
import { siteMedia } from "@/modules/storage/site-media";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10">
      <Link href="/" className="gallery-link">← Back to the gallery</Link>
      <div className="mt-6 grid items-center gap-8 border-y border-border py-8 md:grid-cols-2 md:gap-12">
        <div className="mx-auto w-full max-w-md">{children}</div>
        <figure className="mx-auto w-full max-w-lg">
          <div className="border border-frame bg-mat p-3 sm:p-5"><div className="relative aspect-[4/3] sm:aspect-square">
            <Image src={siteMedia.hero} alt="Preserved flowers suspended in a clear resin tray" fill loading="eager" unoptimized sizes="(max-width: 768px) 90vw, 480px" className="object-cover"/>
          </div></div>
          <figcaption className="mt-3"><p className="gallery-label text-gallery-bronze">From the gallery</p><p className="font-serif text-3xl font-semibold">Preserved florals</p><p className="text-sm text-gallery-secondary">Illustrative photo · Jill Burrow / Pexels</p></figcaption>
        </figure>
      </div>
    </main>
  );
}
