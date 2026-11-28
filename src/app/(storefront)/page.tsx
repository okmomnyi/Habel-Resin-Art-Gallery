import Link from "next/link";
import Image from "next/image";
import { ArtworkPlaceholder } from "@/components/storefront/ArtworkPlaceholder";
import { ProductCard } from "@/components/storefront/ProductCard";
import { NewsletterForm } from "@/components/storefront/NewsletterForm";
import { getFeaturedPublicProducts, getPublicCollections } from "@/modules/catalog/storefront";
import { siteMedia } from "@/modules/storage/site-media";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [products, collections] = await Promise.all([getFeaturedPublicProducts(), getPublicCollections()]);
  return (
    <>
      <section className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 pb-20 pt-8 sm:px-8 md:grid-cols-[1.03fr_.97fr] md:gap-12 md:px-12 md:pb-28 md:pt-12 lg:px-16">
        <div className="order-2 max-w-xl md:order-1 md:py-10">
          <p className="text-[10px] uppercase tracking-[0.23em] text-[#8c7452]">Original art · made in Kenya</p>
          <h1 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(3.35rem,7vw,6.6rem)] leading-[0.9] tracking-[-0.04em] text-[#252923]">Art that<br/>transforms<br/><em className="font-normal">spaces.</em></h1>
          <p className="mt-7 max-w-md text-[15px] leading-7 text-[#64645e]">Original creations shaped by imagination, material and craftsmanship. Made to bring a little wonder into the everyday.</p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/shop" className="inline-flex min-h-12 items-center justify-center bg-[#252923] px-6 text-[10px] uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#41463e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#789a94]">Explore the collection</Link>
            <Link href="/custom-artwork" className="inline-flex min-h-12 items-center justify-center border border-[#bcb6aa] px-6 text-[10px] uppercase tracking-[0.15em] text-[#252923] transition-colors hover:border-[#252923] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#789a94]">Request custom artwork</Link>
          </div>
          <p className="mt-12 border-l border-[#b49a70] pl-4 text-xs leading-6 text-[#77766f]">A small studio creating one thoughtful piece at a time.</p>
        </div>
        <div className="order-1 relative aspect-[1.06/1] min-h-[310px] overflow-hidden md:order-2 md:aspect-[.92/1]">
          <Image src={siteMedia.hero} alt="Sample floral resin artwork with preserved flowers sealed beneath a glossy clear finish" fill priority unoptimized sizes="(max-width: 768px) 100vw, 48vw" className="object-cover" />
          <span className="absolute bottom-3 right-3 bg-white/90 px-2 py-1 text-[9px] text-[#64645e]">Illustrative photo · Jill Burrow / Pexels</span>
        </div>
      </section>

      <section className="border-y border-[#e5e0d7] bg-white/55">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 px-5 py-7 text-center sm:px-8 md:grid-cols-4 md:px-12">
          {["Original, studio-made work", "Thoughtful materials", "Made in Kenya", "Carefully delivered"].map((item, index) => <p key={item} className={`px-3 py-2 text-[9px] uppercase leading-5 tracking-[0.14em] text-[#64645e] ${index % 2 ? "border-l border-[#e5e0d7] md:border-l" : "md:border-l"} ${index === 0 ? "md:border-l-0" : ""}`}>{item}</p>)}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 md:px-12 md:py-28 lg:px-16">
        <div className="mb-10 flex items-end justify-between gap-5">
          <div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">Find your kind of beautiful</p><h2 className="mt-3 font-[family-name:var(--font-display)] text-4xl tracking-[-0.02em] text-[#252923] md:text-5xl">Explore the collections</h2></div>
          <Link href="/shop" className="hidden border-b border-[#b49a70] pb-1 text-[10px] uppercase tracking-[0.12em] sm:block">View all artwork <span aria-hidden="true">↗</span></Link>
        </div>
        {collections.length ? <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          {collections.map((collection, index) => <Link href={`/shop?category=${collection.slug}`} key={collection.slug} className="group">
            <div className="relative aspect-[1.08/1] overflow-hidden">{collection.imageUrl ? <Image src={collection.imageUrl} alt="" fill unoptimized sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-500 group-hover:scale-[1.025]" /> : <ArtworkPlaceholder className="transition duration-500 group-hover:scale-[1.025]" label="Collection image placeholder" index={index}/>}</div>
            <div className="flex items-start justify-between gap-3 pt-4"><div><h3 className="font-[family-name:var(--font-display)] text-2xl text-[#252923]">{collection.name}</h3><p className="mt-1 text-xs text-[#77766f]">{collection.description}</p></div><span aria-hidden="true" className="pt-1 text-[#8c7452]">↗</span></div>
          </Link>)}
        </div> : <div className="border border-dashed border-[#d8d3c9] px-6 py-10 text-center"><p className="font-[family-name:var(--font-display)] text-2xl text-[#252923]">New collections are taking shape.</p><p className="mt-2 text-sm text-[#77766f]">Published categories will appear here as the studio adds work.</p></div>}
        <Link href="/shop" className="mt-8 inline-block border-b border-[#b49a70] pb-1 text-[10px] uppercase tracking-[0.12em] sm:hidden">View all artwork <span aria-hidden="true">↗</span></Link>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 md:px-12 md:py-28 lg:px-16">
        <div className="mb-10 flex items-end justify-between gap-5"><div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">Chosen from the studio</p><h2 className="mt-3 font-[family-name:var(--font-display)] text-4xl tracking-[-0.02em] text-[#252923] md:text-5xl">Featured artwork</h2></div><Link href="/shop" className="hidden border-b border-[#b49a70] pb-1 text-[10px] uppercase tracking-[0.12em] sm:block">Shop all <span aria-hidden="true">↗</span></Link></div>
        {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-4 md:gap-x-6">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="border border-dashed border-[#d8d3c9] px-6 py-10 text-center"><p className="font-[family-name:var(--font-display)] text-2xl text-[#252923]">The first collection is on its way.</p><p className="mt-2 text-sm text-[#77766f]">Featured pieces will appear here when the studio publishes its catalogue.</p><Link href="/shop" className="mt-5 inline-block border-b border-[#b49a70] pb-1 text-[10px] uppercase tracking-[0.12em]">Visit the shop <span aria-hidden="true">↗</span></Link></div>}
      </section>

      <section className="bg-[#e9e5dc]">
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 md:gap-16 md:px-12 md:py-24 lg:px-16">
          <div className="relative aspect-[1.2/1] overflow-hidden"><Image src={siteMedia.studio} alt="A maker pouring clear resin over a blue circular artwork" fill unoptimized sizes="(max-width: 768px) 100vw, 48vw" className="object-cover" /><span className="absolute bottom-3 right-3 bg-white/90 px-2 py-1 text-[9px] text-[#64645e]">Illustrative photo · Thirdman / Pexels</span></div>
          <div className="max-w-lg"><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">A studio, a material, a point of view</p><h2 className="mt-4 font-[family-name:var(--font-display)] text-5xl leading-[1.02] tracking-[-0.03em] text-[#252923]">Made by hand.<br/><em>Meant to be lived with.</em></h2><p className="mt-6 text-sm leading-7 text-[#64645e]">We work with resin for its ability to capture light, colour and movement—then let each piece find its own character. Every work begins in our Kenyan studio and carries the marks of the hands that made it.</p><Link href="/our-story" className="mt-7 inline-flex border-b border-[#b49a70] pb-2 text-[10px] uppercase tracking-[0.13em]">Discover our story <span className="ml-5" aria-hidden="true">↗</span></Link></div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] items-center gap-8 px-5 py-20 sm:px-8 md:grid-cols-[.9fr_1.1fr] md:px-12 md:py-28 lg:px-16">
        <div className="order-2 md:order-1"><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">A piece that begins with you</p><h2 className="mt-4 font-[family-name:var(--font-display)] text-5xl leading-[1.02] text-[#252923]">Your idea,<br/><em>made tangible.</em></h2><p className="mt-5 max-w-md text-sm leading-7 text-[#64645e]">Share the colours, dimensions and feeling you have in mind. We’ll talk through the possibilities and prepare a clear, considered quotation.</p><Link href="/custom-artwork" className="mt-7 inline-flex min-h-12 items-center bg-[#252923] px-6 text-[10px] uppercase tracking-[0.15em] text-white hover:bg-[#41463e]">Start a custom request</Link></div>
        <div className="order-1 relative aspect-[1.16/1] overflow-hidden md:order-2"><Image src={siteMedia.custom} alt="Pressed flower artwork displayed in a simple wooden frame" fill unoptimized sizes="(max-width: 768px) 100vw, 48vw" className="object-cover" /><span className="absolute bottom-3 right-3 bg-white/90 px-2 py-1 text-[9px] text-[#64645e]">Illustrative photo · Merve Bayar / Pexels</span></div>
      </section>

      <section className="border-y border-[#e5e0d7] bg-white/60">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 md:items-center md:px-12 md:py-20 lg:px-16">
          <div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">Studio notes</p><h2 className="mt-3 font-[family-name:var(--font-display)] text-4xl text-[#252923]">A little art in your inbox.</h2><p className="mt-3 max-w-md text-sm leading-6 text-[#77766f]">New work, studio stories and exhibition notes. Only when there is something lovely to share.</p></div>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}
