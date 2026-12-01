import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { CatalogControls } from "@/components/storefront/CatalogControls";
import { getPublicCategories, getPublicProductPage } from "@/modules/catalog/storefront";
import { CataloguePages } from "@/components/storefront/CataloguePages";
import { catalogHref, readCatalogFilters, readPage, type CatalogSearchParams } from "@/modules/catalog/filters";

export const dynamic = "force-dynamic";

export default async function ShopPage({ searchParams }: { searchParams: Promise<CatalogSearchParams> }) {
  const params = await searchParams, filters = readCatalogFilters(params);
  const href = catalogHref("/shop", filters);
  const filtered = href !== "/shop";
  const [{ products, total, page, pages }, categories] = await Promise.all([
    getPublicProductPage(filters, readPage(params.page)),
    getPublicCategories(),
  ]);
  return <div className="mx-auto min-h-[70vh] max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 md:px-12 md:pt-16 lg:px-16">
    <nav aria-label="Breadcrumb" className="mb-6 text-sm font-medium text-gallery-secondary"><Link href="/" className="gallery-link">Home</Link><span aria-hidden="true" className="mx-2">/</span><span aria-current="page">Shop</span></nav>
    <div className="flex flex-col justify-between gap-5 border-b border-border pb-8 md:flex-row md:items-end">
      <div><p className="gallery-kicker">The studio collection</p><h1 className="mt-2 font-serif text-5xl font-semibold tracking-tight md:text-6xl">Artwork</h1><p className="mt-3 max-w-xl text-lg leading-relaxed text-gallery-copy">Original pieces made with care. Each work has its own story, surface and light.</p></div>
      <p className="gallery-label text-gallery-secondary">{total} {total === 1 ? "piece" : "pieces"}</p>
    </div>
    <div className="mt-5"><CatalogControls key={href} action="/shop" filters={filters} categories={categories}/></div>
    {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="py-24 text-center"><p className="font-serif text-3xl font-semibold">{filtered ? "No pieces match these filters." : "The next collection is being prepared."}</p><p className="mx-auto mt-3 max-w-md leading-7 text-gallery-copy">{filtered ? "Try a different search or clear the filters to explore all available work." : "Published artwork will appear here once it has been added to the studio catalogue."}</p>{filtered && <Link href="/shop" className="gallery-link mt-6 inline-block">Clear filters</Link>}</div>}
    <CataloguePages path="/shop" filters={filters} page={page} pages={pages}/>
  </div>;
}
