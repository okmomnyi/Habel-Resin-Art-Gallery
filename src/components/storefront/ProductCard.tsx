import Link from "next/link";
import type { StoreProduct } from "./types";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";

export function ProductCard({ product }: { product: StoreProduct }) {
  return (
    <article className="group min-w-0">
      <Link href={`/shop/${product.slug}`} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage">
        <div className="relative aspect-[4/5] overflow-hidden bg-mat">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt={product.imageAlt || product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" />
          ) : <ArtworkPlaceholder className="transition duration-500 group-hover:scale-[1.025]" index={product.name.length} />}
        </div>
        <div className="mt-3 border-t border-gallery-green/35 pt-3">
          <p className="gallery-label text-gallery-bronze">{product.category && `${product.category} · `}{product.productType === "READY_MADE" ? "One of a kind" : "Made to order"}</p>
          <h3 className="mt-1 font-serif text-2xl leading-tight font-semibold wrap-break-word text-charcoal group-hover:underline">{product.name}</h3>
          <p className="mt-2 text-base font-semibold text-charcoal">{product.price}</p>
          <p className="mt-1 text-sm text-gallery-secondary">{product.availability}</p>
        </div>
      </Link>
    </article>
  );
}
