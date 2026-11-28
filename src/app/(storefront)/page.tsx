import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { GalleryIcon, type GalleryIconName } from "@/components/GalleryIcon";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { HeroCarousel, type HeroSlide } from "@/components/storefront/HeroCarousel";
import { CollectionGrid } from "@/components/storefront/CollectionGrid";
import { ProductCard } from "@/components/storefront/ProductCard";
import { NewsletterForm } from "@/components/storefront/NewsletterForm";
import { getFeaturedPublicProducts, getPublicCollections } from "@/modules/catalog/storefront";
import { siteMedia } from "@/modules/storage/site-media";

export const dynamic = "force-dynamic";

const slides = [
  { title: "Art that transforms spaces.", label: "Original art · Made in Kenya", description: "Explore resin pieces shaped by colour, light and the work of the artist’s hand.", action: "Shop artwork", href: "/shop",
    image: siteMedia.hero, alt: "Preserved flowers suspended in a clear resin tray", credit: "Jill Burrow" },
  { title: "Inside the resin studio.", label: "A closer look · The process", description: "From the first pour to the final polish, discover the material behind the work.", action: "Meet the studio", href: "/our-story",
    image: siteMedia.studio, alt: "Clear resin being poured over a blue circular artwork", credit: "Thirdman" },
  { title: "Your idea, made tangible.", label: "Custom artwork · Commissions", description: "Start with a flower, a colour or a memory. Work with the studio on a piece of your own.", action: "Request custom artwork", href: "/custom-artwork",
    image: siteMedia.custom, alt: "Pressed flowers arranged in a simple wooden frame", credit: "Merve Bayar" },
] as const satisfies readonly [HeroSlide, ...HeroSlide[]];

const studioNotes = [
  ["brush", "Original artwork", "Made by hand"],
  ["collection", "Thoughtful materials", "Resin, colour and light"],
  ["pin", "Made in Kenya", "From our Kenyan studio"],
  ["delivery", "Careful delivery", "Packed for the journey"],
] as const satisfies readonly (readonly [GalleryIconName, string, string])[];

function GalleryPlate({ plate, title, src, alt, credit }: {
  plate: string; title: string; src: string; alt: string; credit: string;
}) {
  return <figure className="min-w-0">
    <div className="border border-frame bg-mat p-3 sm:p-5">
      <div className="relative aspect-[4/3] overflow-hidden border-4 border-white bg-surface">
        <Image src={src} alt={alt} fill unoptimized sizes="(max-width: 767px) 100vw, 52vw" className="object-cover" />
      </div>
    </div>
    <figcaption className="flex items-start gap-3 pt-3 sm:gap-4">
      <span className="gallery-label mt-1 shrink-0 border-r border-gallery-bronze/50 pr-3 text-gallery-bronze sm:pr-4">Plate {plate}</span>
      <div><p className="font-serif text-2xl leading-tight font-semibold text-charcoal">{title}</p>
        <p className="mt-1 text-sm leading-5 text-gallery-secondary">Illustrative photo · {credit} / Pexels</p></div>
    </figcaption>
  </figure>;
}

async function HomeCatalogue() {
  const [products, collections] = await Promise.all([getFeaturedPublicProducts(), getPublicCollections(3)]);
  return (
    <>
      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 md:py-20 lg:px-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div><p className="gallery-kicker">Find your kind of beautiful</p><h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight md:text-5xl">Explore the collections</h2></div>
          <Link href="/collections" className="gallery-link">View all collections <span aria-hidden="true">↗</span></Link>
        </div>
        <CollectionGrid collections={collections}/>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 pb-14 sm:px-8 md:pb-20 lg:px-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-10"><div><p className="gallery-kicker">Chosen from the studio</p><h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight md:text-5xl">Featured artwork</h2></div><Link href="/shop" className="gallery-link">Shop all <span aria-hidden="true">↗</span></Link></div>
        {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-4 md:gap-x-6">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="border border-border bg-surface/60 px-6 py-10 text-center"><p className="font-serif text-2xl font-semibold">The first collection is on its way.</p><p className="mt-2 text-gallery-secondary">Featured pieces will appear here when the studio publishes its catalogue.</p><Link href="/shop" className="gallery-link mt-5 inline-block">Visit the shop <span aria-hidden="true">↗</span></Link></div>}
      </section>

    </>
  );
}

export default function HomePage() {
  return <>
      <HeroCarousel slides={slides}/>
      <ul aria-label="Studio notes" className="grid grid-cols-2 border-y border-border bg-ivory md:grid-cols-4">
        {studioNotes.map(([icon, title, note]) => <li key={title} className="flex items-center gap-3 border-border px-4 py-4 even:border-l sm:px-6 md:not-first:border-l lg:px-8">
          <GalleryIcon name={icon} className="size-6 shrink-0 text-gallery-bronze"/>
          <div><p className="text-sm font-bold">{title}</p><p className="mt-0.5 text-sm text-gallery-secondary">{note}</p></div>
        </li>)}
      </ul>
      <Suspense fallback={<LoadingSkeleton gallery label="Loading collections and featured artwork"/>}><HomeCatalogue/></Suspense>
      <section className="bg-mat">
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 md:gap-16 md:px-12 md:py-24 lg:px-16">
          <GalleryPlate plate="01" title="Resin in process" src={siteMedia.studio} alt="A maker pouring clear resin over a blue circular artwork" credit="Thirdman" />
          <div className="max-w-lg"><p className="gallery-kicker">A studio, a material, a point of view</p><h2 className="mt-4 font-serif text-4xl leading-tight font-semibold md:text-5xl">Made by hand.<br/><em>Meant to be lived with.</em></h2><p className="mt-6 text-lg leading-relaxed text-gallery-copy">We work with resin for its ability to capture light, colour and movement—then let each piece find its own character. Every work begins in our Kenyan studio and carries the marks of the hands that made it.</p><Link href="/our-story" className="gallery-link mt-6 inline-block">Discover our story <span aria-hidden="true">↗</span></Link></div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] items-center gap-8 px-5 py-20 sm:px-8 md:grid-cols-[.9fr_1.1fr] md:px-12 md:py-28 lg:px-16">
        <div><p className="gallery-kicker">A piece that begins with you</p><h2 className="mt-4 font-serif text-4xl leading-tight font-semibold md:text-5xl">Your idea,<br/><em>made tangible.</em></h2><p className="mt-5 max-w-md text-lg leading-relaxed text-gallery-copy">Share the colours, dimensions and feeling you have in mind. We’ll talk through the possibilities and prepare a clear, considered quotation.</p><Link href="/custom-artwork" className="gallery-button mt-7">Start a custom request</Link></div>
        <GalleryPlate plate="02" title="Pressed flower study" src={siteMedia.custom} alt="Pressed flower artwork displayed in a simple wooden frame" credit="Merve Bayar" />
      </section>

      <section className="border-y border-border bg-surface/60">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 md:items-center md:px-12 md:py-20 lg:px-16">
          <div><p className="gallery-kicker">Studio notes</p><h2 className="mt-3 font-serif text-4xl font-semibold">A little art in your inbox.</h2><p className="mt-3 max-w-md text-base leading-7 text-gallery-copy">New work, studio stories and exhibition notes. Only when there is something lovely to share.</p></div>
          <NewsletterForm />
        </div>
      </section>
    </>;
}
