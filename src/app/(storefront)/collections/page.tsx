import { CollectionGrid } from "@/components/storefront/CollectionGrid";
import { getPublicCollections } from "@/modules/catalog/storefront";

export const metadata = { title: "Collections" };
export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const collections = await getPublicCollections();
  return <section className="mx-auto min-h-[65vh] max-w-[1440px] px-5 py-12 sm:px-8 lg:px-16">
    <p className="gallery-kicker">The gallery index</p>
    <h1 className="mt-3 font-serif text-5xl font-semibold md:text-6xl">Collections</h1>
    <p className="mt-3 mb-8 max-w-xl text-lg text-gallery-copy">Explore the studio by collection. Select a collection to see its available work.</p>
    <CollectionGrid collections={collections}/>
  </section>;
}
