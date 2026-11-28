import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { getPublicCategories, getPublicProducts } from "@/modules/catalog/storefront";

export const dynamic = "force-dynamic";

type Search = Promise<{ q?: string | string[]; category?: string | string[]; availability?: string | string[]; sort?: string | string[] }>;

export default async function ShopPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = rawQuery?.trim().slice(0, 80);
  const category = Array.isArray(params.category) ? params.category[0] : params.category;
  const availability = params.availability === "ready" || params.availability === "made-to-order" ? params.availability : undefined;
  const sort = params.sort === "price-asc" || params.sort === "price-desc" ? params.sort : "newest";
  const [products, categories] = await Promise.all([
    getPublicProducts({ query, category, availability, sort }),
    getPublicCategories(),
  ]);
  return <div className="mx-auto min-h-[70vh] max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 md:px-12 md:pt-16 lg:px-16">
    <nav aria-label="Breadcrumb" className="mb-8 text-[9px] uppercase tracking-[0.15em] text-[#77766f]"><Link href="/">Home</Link><span className="mx-2">/</span>Shop</nav>
    <div className="flex flex-col justify-between gap-5 border-b border-[#e5e0d7] pb-8 md:flex-row md:items-end">
      <div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">The studio collection</p><h1 className="mt-2 font-[family-name:var(--font-display)] text-5xl tracking-[-0.03em] text-[#252923] md:text-6xl">Artwork</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#77766f]">Original pieces made with care. Each work has its own story, surface and light.</p></div>
      <p className="text-xs text-[#77766f]">{products.length} {products.length === 1 ? "piece" : "pieces"}</p>
    </div>
    <form method="get" className="my-7 grid gap-3 border-b border-[#e5e0d7] pb-7 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1fr)_220px_190px_160px_auto] lg:items-end">
      <div><label htmlFor="q" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-[#77766f]">Search artwork</label><input id="q" name="q" defaultValue={query} placeholder="Try a material or name" className="h-11 w-full border border-[#d8d3c9] bg-white/65 px-3 text-sm outline-none focus:border-[#789a94]"/></div>
      <div><label htmlFor="category" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-[#77766f]">Collection</label><select id="category" name="category" defaultValue={category ?? ""} className="h-11 w-full border border-[#d8d3c9] bg-white/65 px-3 text-sm outline-none focus:border-[#789a94]"><option value="">All collections</option>{categories.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}</select></div>
      <div><label htmlFor="availability" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-[#77766f]">Availability</label><select id="availability" name="availability" defaultValue={availability ?? ""} className="h-11 w-full border border-[#d8d3c9] bg-white/65 px-3 text-sm outline-none focus:border-[#789a94]"><option value="">All pieces</option><option value="ready">Ready-made</option><option value="made-to-order">Made to order</option></select></div>
      <div><label htmlFor="sort" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-[#77766f]">Sort by</label><select id="sort" name="sort" defaultValue={sort} className="h-11 w-full border border-[#d8d3c9] bg-white/65 px-3 text-sm outline-none focus:border-[#789a94]"><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></div>
      <div className="flex gap-3"><button className="h-11 bg-[#252923] px-5 text-[9px] uppercase tracking-[0.14em] text-white hover:bg-[#41463e]">Apply</button><Link href="/shop" className="flex h-11 items-center px-2 text-[9px] uppercase tracking-[0.12em] text-[#77766f]">Clear</Link></div>
    </form>
    {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="py-24 text-center"><p className="font-[family-name:var(--font-display)] text-3xl text-[#252923]">{query || params.category || params.availability ? "No pieces match these filters." : "The next collection is being prepared."}</p><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#77766f]">{query || params.category || params.availability ? "Try a different search or clear the filters to explore all available work." : "Published artwork will appear here once it has been added to the studio catalogue."}</p>{(query || params.category || params.availability) && <Link href="/shop" className="mt-6 inline-block border-b border-[#b49a70] pb-1 text-[10px] uppercase tracking-[0.12em]">Clear filters</Link>}</div>}
  </div>;
}
