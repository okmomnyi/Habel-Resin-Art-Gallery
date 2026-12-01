import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { getPublicProductPage } from "@/modules/catalog/storefront";
import { readPage } from "@/modules/catalog/filters";
import { CataloguePages } from "@/components/storefront/CataloguePages";

export const metadata = { title: "Search artwork" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  const { q, page: requested } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
  const { products: results, page, pages } = query ? await getPublicProductPage({ query }, readPage(requested)) : { products: [], page: 1, pages: 1 };
  return <section className="mx-auto min-h-[65vh] max-w-6xl px-5 py-12 sm:px-8">
    <p className="gallery-kicker">Find a piece</p>
    <h1 className="mt-3 font-serif text-5xl font-semibold">Search artwork</h1>
    <form action="/search" role="search" className="my-7 flex max-w-2xl flex-wrap items-end gap-3">
      <label className="min-w-[12rem] flex-1 font-semibold">Artwork name or material
        <input key={query} type="search" name="q" defaultValue={query} maxLength={80} placeholder="Try flowers or resin" className="mt-2 block h-12 w-full border border-frame bg-surface px-3 font-normal placeholder:text-gallery-secondary"/>
      </label>
      <button className="gallery-button">Search</button>
    </form>
    {query ? <>
      <h2 className="mb-5 border-t border-border pt-5 font-serif text-3xl font-semibold wrap-anywhere">{results.length ? "Results" : "No results"} for “{query}”</h2>
      {results.length ? <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4">{results.map(product => <ProductCard key={product.id} product={product}/>)}</div>
        : <p>Try a different spelling or <Link className="gallery-link" href="/collections">browse the collections</Link>.</p>}
    </> : <p className="text-gallery-copy">Search the catalogue, or <Link href="/collections" className="gallery-link">browse by collection</Link>.</p>}
    <CataloguePages path="/search" filters={{ query }} page={page} pages={pages}/>
  </section>;
}
