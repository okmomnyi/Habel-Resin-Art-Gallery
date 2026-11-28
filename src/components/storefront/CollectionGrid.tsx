import Image from "next/image";
import Link from "next/link";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";
import type { StoreCollection } from "./types";

export function CollectionGrid({ collections }: { collections: StoreCollection[] }) {
  if (!collections.length) return <p className="border border-border bg-surface px-6 py-10 text-center text-gallery-secondary">New collections are taking shape. Check back as the studio adds work.</p>;
  return <div className="grid gap-6 md:grid-cols-3">
    {collections.map((collection, index) => <Link href={`/shop?category=${encodeURIComponent(collection.slug)}`} key={collection.slug} className="group min-w-0">
      <div className="relative aspect-[1.08/1] overflow-hidden">{collection.imageUrl
        ? <Image src={collection.imageUrl} alt="" fill unoptimized sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-500 group-hover:scale-[1.025]" />
        : <ArtworkPlaceholder label="Collection image placeholder" index={index}/>}</div>
      <div className="mt-3 flex items-start justify-between gap-3 border-t border-gallery-green/35 pt-3">
        <div><h3 className="font-serif text-3xl font-semibold group-hover:underline">{collection.name}</h3><p className="mt-1 leading-6 text-gallery-copy">{collection.description}</p></div>
        <span aria-hidden="true" className="pt-1 text-gallery-bronze">↗</span>
      </div>
    </Link>)}
  </div>;
}
