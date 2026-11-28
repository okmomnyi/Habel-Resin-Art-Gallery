import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArtworkPlaceholder } from "@/components/storefront/ArtworkPlaceholder";
import { getPublicProductBySlug, getPublicProducts } from "@/modules/catalog/storefront";
import { AddToBag } from "@/components/storefront/CartState";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);
  if (!product) notFound();
  const related = (await getPublicProducts({ category: undefined })).filter((item) => item.slug !== product.slug && item.category === product.category).slice(0, 3);
  const available = product.productType === "MADE_TO_ORDER" || product.availability === "Ready to ship";
  return <>
    <div className="mx-auto max-w-[1440px] px-5 pt-8 sm:px-8 md:px-12 lg:px-16"><nav aria-label="Breadcrumb" className="text-[9px] uppercase tracking-[0.15em] text-[#77766f]"><Link href="/">Home</Link><span className="mx-2">/</span><Link href="/shop">Shop</Link><span className="mx-2">/</span>{product.name}</nav></div>
    <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-8 sm:px-8 md:grid-cols-[1.12fr_.88fr] md:gap-14 md:px-12 md:py-12 lg:px-16">
      <div className="grid gap-3 sm:grid-cols-2">
        {product.images.length ? product.images.map((image, index) => <div key={`${image.url}-${index}`} className={`relative aspect-[.88/1] overflow-hidden bg-[#e8e3da] ${index === 0 ? "sm:col-span-2 sm:aspect-[1.16/1]" : ""}`}><Image src={image.url} alt={image.alt} fill unoptimized sizes="(max-width: 768px) 100vw, 58vw" className="object-cover"/></div>) : <div className="aspect-[.9/1] sm:col-span-2 sm:aspect-[1.16/1]"><ArtworkPlaceholder className="h-full" label="Product artwork photography placeholder"/></div>}
      </div>
      <div className="md:sticky md:top-10 md:self-start md:pt-8">
        {product.category && <p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">{product.category}</p>}
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-5xl leading-[1.02] tracking-[-0.03em] text-[#252923] md:text-6xl">{product.name}</h1>
        <p className="mt-5 text-lg text-[#252923]">{product.price}</p>
        <p className="mt-4 inline-flex items-center gap-2 text-xs text-[#64645e]"><span className={`h-1.5 w-1.5 rounded-full ${available ? "bg-[#789a94]" : "bg-[#9c6458]"}`}/>{product.availability}</p>
        <div className="mt-7 h-px bg-[#e5e0d7]"/>
        <p className="mt-7 whitespace-pre-line text-sm leading-7 text-[#64645e]">{product.description}</p>
        {product.productType === "MADE_TO_ORDER" && product.preparationDays && <p className="mt-5 text-xs text-[#77766f]">Please allow approximately {product.preparationDays} days for preparation.</p>}
        {available ? <div className="mt-8"><AddToBag product={product} disabled={!available}/><p className="mt-2 text-center text-[10px] text-[#77766f]">Your bag is saved on this device. Stock and final pricing are checked securely at checkout.</p><Link href="/contact" className="mt-3 flex min-h-11 w-full items-center justify-center border border-[#bcb6aa] text-[10px] uppercase tracking-[0.15em]">Enquire about this piece</Link></div> : <p className="mt-8 border border-[#e5e0d7] p-4 text-xs text-[#77766f]">This piece is not currently available. Contact the studio to ask about a similar commission.</p>}
        <div className="mt-10 border-t border-[#e5e0d7] pt-6">
          {[ ["Materials", product.materials], ["Dimensions", product.dimensions], ["Care", product.careInstructions], ["Delivery", "Carefully packed and delivered from our studio in Kenya." ] ].filter((entry) => entry[1]).map(([label, value]) => <details key={label} className="group border-b border-[#e5e0d7] py-4"><summary className="flex cursor-pointer list-none justify-between text-[10px] uppercase tracking-[0.14em] text-[#45483f]">{label}<span className="text-[#8c7452] transition group-open:rotate-45" aria-hidden="true">+</span></summary><p className="mt-3 text-xs leading-6 text-[#77766f]">{value}</p></details>)}
        </div>
      </div>
    </section>
    {!!related.length && <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 md:px-12 md:py-24 lg:px-16"><h2 className="mb-8 font-[family-name:var(--font-display)] text-4xl text-[#252923]">You may also like</h2><div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6">{related.map((item) => <Link key={item.id} href={`/shop/${item.slug}`} className="group"><div className="relative aspect-[4/5] overflow-hidden bg-[#e8e3da]">{item.imageUrl ? <Image src={item.imageUrl} alt={item.imageAlt || item.name} fill unoptimized sizes="(max-width: 768px) 50vw, 33vw" className="object-cover transition group-hover:scale-[1.025]"/> : <ArtworkPlaceholder className="h-full transition group-hover:scale-[1.025]"/>}</div><h3 className="mt-4 font-[family-name:var(--font-display)] text-2xl text-[#252923]">{item.name}</h3><p className="mt-1 text-sm text-[#64645e]">{item.price}</p></Link>)}</div></section>}
  </>;
}
