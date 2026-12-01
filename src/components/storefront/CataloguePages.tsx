import Link from "next/link";
import { catalogHref, type CatalogFilters } from "@/modules/catalog/filters";

export function CataloguePages({ path, filters, page, pages }: { path: "/shop" | "/search"; filters: CatalogFilters; page: number; pages: number }) {
  if (pages <= 1) return null;
  return <nav aria-label="Catalogue pages" className="mt-8 flex items-center justify-center gap-5">
    {page > 1 && <Link className="gallery-link" href={catalogHref(path, filters, page - 1)}>Previous page</Link>}
    <span aria-current="page">Page {page} of {pages}</span>
    {page < pages && <Link className="gallery-link" href={catalogHref(path, filters, page + 1)}>Next page</Link>}
  </nav>;
}
