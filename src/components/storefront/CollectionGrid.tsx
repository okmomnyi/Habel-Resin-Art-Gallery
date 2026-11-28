import Image from "next/image";
import Link from "next/link";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";
import { GalleryIcon } from "@/components/GalleryIcon";
import type { StoreCollection } from "./types";

export function CollectionGrid({ collections }: { collections: StoreCollection[] }) {
  if (!collections.length) return <p className="border border-border bg-surface px-6 py-10 text-center text-gallery-secondary">New collections are taking shape. Check back as the studio adds work.</p>;
  return <div className="grid gap-6 md:grid-cols-3">
    {collections.map((collection, index) => <Link href={`/shop?category=${encodeURIComponent(collection.slug)}`} key={collection.slug} className="group min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <div className="relative aspect-[1.08/1] overflow-hidden">{collection.imageUrl
        ? <Image src={collection.imageUrl} alt="" fill unoptimized sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-500 group-hover:scale-[1.025]" />
        : <ArtworkPlaceholder label="Collection image placeholder" index={index}/>}</div>
      <div className="border-t border-border p-4 text-center">
        <GalleryIcon name="collection" className="mx-auto mb-2 size-5 text-gallery-bronze"/>
        <h3 className="font-serif text-2xl font-semibold group-hover:underline">{collection.name}</h3>
        <p className="mx-auto mt-1 max-w-[44ch] text-sm leading-6 text-gallery-copy">{collection.description}</p>
      </div>
    </Link>)}
  </div>;
}
