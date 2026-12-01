import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArtworkPlaceholder } from "@/components/storefront/ArtworkPlaceholder";
import { getPublicProductBySlug, getPublicProducts } from "@/modules/catalog/storefront";
import { AddToCart } from "@/components/storefront/CartState";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);
  if (!product) notFound();
  const related = (await getPublicProducts({ category: undefined })).filter((item) => item.slug !== product.slug && item.category === product.category).slice(0, 3);
  const available = product.productType === "MADE_TO_ORDER" || product.availability === "Ready to ship";
  return <>
    <div className="mx-auto max-w-[1440px] px-5 pt-8 sm:px-8 md:px-12 lg:px-16"><nav aria-label="Breadcrumb" className="text-sm font-medium text-gallery-secondary"><Link href="/" className="gallery-link">Home</Link><span aria-hidden="true" className="mx-2">/</span><Link href="/shop" className="gallery-link">Shop</Link><span aria-hidden="true" className="mx-2">/</span><span aria-current="page">{product.name}</span></nav></div>
    <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-8 sm:px-8 md:grid-cols-[1.12fr_.88fr] md:gap-14 md:px-12 md:py-12 lg:px-16">
      <div className="grid gap-3 sm:grid-cols-2">
        {product.images.length ? product.images.map((image, index) => <div key={`${image.url}-${index}`} className={`relative aspect-[.88/1] overflow-hidden bg-mat ${index === 0 ? "sm:col-span-2 sm:aspect-[1.16/1]" : ""}`}><Image src={image.url} alt={image.alt} fill unoptimized sizes="(max-width: 768px) 100vw, 58vw" className="object-cover"/></div>) : <div className="aspect-[.9/1] sm:col-span-2 sm:aspect-[1.16/1]"><ArtworkPlaceholder className="h-full" label="Product artwork photography placeholder"/></div>}
      </div>
      <div className="md:sticky md:top-10 md:self-start md:pt-8">
        {product.category && <p className="gallery-kicker">{product.category}</p>}
        <h1 className="mt-3 font-serif text-5xl leading-[1.02] font-semibold tracking-tight md:text-6xl">{product.name}</h1>
        <p className="mt-5 text-xl font-semibold">{product.price}</p>
        <p className="mt-4 inline-flex items-center gap-2 text-sm text-gallery-copy"><span className={`size-2 rounded-full ${available ? "bg-gallery-green" : "bg-[#9c6458]"}`}/>{product.availability}</p>
        <div className="mt-7 h-px bg-border"/>
        <p className="mt-7 text-base leading-7 whitespace-pre-line text-gallery-copy">{product.description}</p>
        {product.productType === "MADE_TO_ORDER" && product.preparationDays && <p className="mt-5 text-sm text-gallery-secondary">Please allow approximately {product.preparationDays} days for preparation.</p>}
        {available ? <div className="mt-8"><AddToCart product={product} disabled={!available}/><p className="mt-2 text-center text-sm text-gallery-secondary">Your cart is saved on this device. Stock and final pricing are checked securely at checkout.</p><Link href="/contact" className="gallery-button-outline mt-3 w-full">Enquire about this piece</Link></div> : <p className="mt-8 border border-border p-4 text-base text-gallery-copy">This piece is not currently available. Contact the studio to ask about a similar commission.</p>}
        <div className="mt-10 border-t border-border pt-6">
          {[ ["Materials", product.materials], ["Dimensions", product.dimensions], ["Care", product.careInstructions], ["Delivery", "Carefully packed and delivered from our studio in Kenya." ] ].filter((entry) => entry[1]).map(([label, value]) => <details key={label} className="group border-b border-border py-4"><summary className="flex cursor-pointer list-none justify-between text-base font-semibold">{label}<span className="text-gallery-bronze transition group-open:rotate-45" aria-hidden="true">+</span></summary><p className="mt-3 text-base leading-7 text-gallery-copy">{value}</p></details>)}
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-[1440px] border-t border-border px-5 py-10 sm:px-8 md:px-12 lg:px-16">
      <h2 className="font-serif text-3xl">Verified buyer reviews</h2>
      {product.reviews.length ? <ul className="mt-4 divide-y divide-border">{product.reviews.map((r, i) => <li key={i} className="py-3">
        <p className="font-semibold">{r.rating} out of 5 <span className="text-sm font-normal text-muted"> · Verified purchase</span></p>
        {r.comment && <p className="mt-1 whitespace-pre-wrap break-words">{r.comment}</p>}</li>)}</ul> : <p className="mt-3 text-gallery-secondary">No published reviews yet.</p>}
    </section>
    {!!related.length && <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 md:px-12 md:py-24 lg:px-16"><h2 className="mb-8 font-[family-name:var(--font-display)] text-4xl text-charcoal">You may also like</h2><div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6">{related.map((item) => <Link key={item.id} href={`/shop/${item.slug}`} className="group"><div className="relative aspect-[4/5] overflow-hidden bg-mat">{item.imageUrl ? <Image src={item.imageUrl} alt={item.imageAlt || item.name} fill unoptimized sizes="(max-width: 768px) 50vw, 33vw" className="object-cover transition group-hover:scale-[1.025]"/> : <ArtworkPlaceholder className="h-full transition group-hover:scale-[1.025]"/>}</div><h3 className="mt-4 font-[family-name:var(--font-display)] text-2xl text-charcoal">{item.name}</h3><p className="mt-1 text-sm text-gallery-copy">{item.price}</p></Link>)}</div></section>}
  </>;
}
