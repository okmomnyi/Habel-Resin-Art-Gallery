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
    <nav aria-label="Breadcrumb" className="mb-6 text-sm font-medium text-gallery-secondary"><Link href="/" className="gallery-link">Home</Link><span aria-hidden="true" className="mx-2">/</span><span aria-current="page">Shop</span></nav>
    <div className="flex flex-col justify-between gap-5 border-b border-border pb-8 md:flex-row md:items-end">
      <div><p className="gallery-kicker">The studio collection</p><h1 className="mt-2 font-serif text-5xl font-semibold tracking-tight md:text-6xl">Artwork</h1><p className="mt-3 max-w-xl text-lg leading-relaxed text-gallery-copy">Original pieces made with care. Each work has its own story, surface and light.</p></div>
      <p className="gallery-label text-gallery-secondary">{products.length} {products.length === 1 ? "piece" : "pieces"}</p>
    </div>
    <form method="get" className="my-7 grid gap-4 border-b border-border pb-7 sm:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto] xl:items-end">
      <div><label htmlFor="q" className="mb-2 block font-semibold">Search artwork</label><input id="q" name="q" defaultValue={query} placeholder="Try a material or name" className="h-12 w-full border border-gallery-secondary bg-surface px-3 text-base placeholder:text-gallery-secondary"/></div>
      <div><label htmlFor="category" className="mb-2 block font-semibold">Collection</label><select id="category" name="category" defaultValue={category ?? ""} className="h-12 w-full border border-gallery-secondary bg-surface px-3 text-base"><option value="">All collections</option>{categories.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}</select></div>
      <div><label htmlFor="availability" className="mb-2 block font-semibold">Availability</label><select id="availability" name="availability" defaultValue={availability ?? ""} className="h-12 w-full border border-gallery-secondary bg-surface px-3 text-base"><option value="">All pieces</option><option value="ready">Ready-made</option><option value="made-to-order">Made to order</option></select></div>
      <div><label htmlFor="sort" className="mb-2 block font-semibold">Sort by</label><select id="sort" name="sort" defaultValue={sort} className="h-12 w-full border border-gallery-secondary bg-surface px-3 text-base"><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></div>
      <div className="flex items-center gap-4"><button className="gallery-button">Apply</button><Link href="/shop" className="gallery-link">Clear</Link></div>
    </form>
    {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="py-24 text-center"><p className="font-serif text-3xl font-semibold">{query || params.category || params.availability ? "No pieces match these filters." : "The next collection is being prepared."}</p><p className="mx-auto mt-3 max-w-md leading-7 text-gallery-copy">{query || params.category || params.availability ? "Try a different search or clear the filters to explore all available work." : "Published artwork will appear here once it has been added to the studio catalogue."}</p>{(query || params.category || params.availability) && <Link href="/shop" className="gallery-link mt-6 inline-block">Clear filters</Link>}</div>}
  </div>;
}
