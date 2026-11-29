import Link from "next/link";
import type { StoreProduct } from "./types";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";

export function ProductCard({ product, compact = false }: { product: StoreProduct; compact?: boolean }) {
  return (
    <article className="group min-w-0">
      <Link href={`/shop/${product.slug}`} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage">
        <div className={`relative overflow-hidden bg-mat ${compact ? "aspect-[4/3] rounded" : "aspect-[4/5]"}`}>
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt={product.imageAlt || product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" />
          ) : <ArtworkPlaceholder className="transition duration-500 group-hover:scale-[1.025]" index={product.name.length} />}
        </div>
        <div className={compact ? "pt-2" : "mt-3 border-t border-gallery-green/35 pt-3"}>
          <p className={compact ? "text-xs font-medium text-gallery-bronze" : "gallery-label text-gallery-bronze"}>{compact && product.category ? product.category : <>{product.category && `${product.category} · `}{product.productType === "READY_MADE" ? "One of a kind" : "Made to order"}</>}</p>
          <h3 className={`mt-1 font-serif leading-tight font-semibold wrap-break-word text-charcoal group-hover:underline ${compact ? "text-lg" : "text-2xl"}`}>{product.name}</h3>
          <p className={`font-semibold text-charcoal ${compact ? "mt-1 text-sm" : "mt-2 text-base"}`}>{product.price}</p>
          <p className={`mt-1 text-gallery-secondary ${compact ? "text-xs" : "text-sm"}`}>{product.availability}</p>
        </div>
      </Link>
    </article>
  );
}
