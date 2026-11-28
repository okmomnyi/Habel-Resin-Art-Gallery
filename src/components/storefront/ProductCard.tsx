import Link from "next/link";
import type { StoreProduct } from "./types";
import { ArtworkPlaceholder } from "./ArtworkPlaceholder";

export function ProductCard({ product }: { product: StoreProduct }) {
  return (
    <article className="group min-w-0">
      <Link href={`/shop/${product.slug}`} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#789a94]">
        <div className="relative aspect-[4/5] overflow-hidden bg-[#e8e3da]">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt={product.imageAlt || product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" />
          ) : <ArtworkPlaceholder className="transition duration-500 group-hover:scale-[1.025]" index={product.name.length} />}
          <span className="absolute left-3 top-3 bg-[#f5f1e9]/95 px-2.5 py-1.5 text-[9px] uppercase tracking-[0.15em] text-[#45483f]">
            {product.productType === "READY_MADE" ? "One of a kind" : "Made to order"}
          </span>
        </div>
        <div className="flex items-start justify-between gap-4 pt-4">
          <div>
            {product.category && <p className="mb-1 text-[10px] uppercase tracking-[0.17em] text-[#77766f]">{product.category}</p>}
            <h3 className="font-[family-name:var(--font-display)] text-[22px] leading-tight text-[#252923]">{product.name}</h3>
            <p className="mt-1 text-xs text-[#77766f]">{product.availability}</p>
          </div>
          <p className="pt-1 text-sm text-[#252923]">{product.price}</p>
        </div>
      </Link>
    </article>
  );
}
