"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { GalleryIcon } from "@/components/GalleryIcon";
import type { CatalogFilters } from "@/modules/catalog/filters";

export function CatalogControls({ action, filters, categories }: {
  action: "/account" | "/shop"; filters: CatalogFilters; categories: { slug: string; name: string }[];
}) {
  const panel = useId();
  const count = Number(Boolean(filters.category)) + Number(Boolean(filters.availability)) + Number(Boolean(filters.sort && filters.sort !== "newest")) + Number(Boolean(filters.minPrice || filters.maxPrice));
  const [open, setOpen] = useState(count > 0);
  const field = "mt-1 block h-11 w-full rounded border border-frame bg-surface px-2 text-sm font-normal";
  return <form method="get" action={action} role="search" aria-label="Search and filter artwork" className="mb-5 rounded-lg border border-border bg-surface p-3">
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex h-11 min-w-0 basis-full items-center gap-2 rounded border border-frame bg-ivory px-3 focus-within:outline-2 focus-within:outline-sage sm:flex-1">
        <GalleryIcon name="search" className="size-4 shrink-0 text-gallery-secondary"/><span className="sr-only">Search artwork</span>
        <input type="search" name="q" defaultValue={filters.query} maxLength={80} placeholder="Search artwork or material" className="h-full min-w-0 flex-1 text-base outline-none placeholder:text-gallery-secondary sm:text-sm"/>
      </label>
      <button className="min-h-11 rounded bg-charcoal px-4 text-sm font-semibold text-on-action">Search</button>
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} className="inline-flex min-h-11 items-center gap-2 rounded border border-frame px-3 text-sm font-semibold">
        <GalleryIcon name="filter" className="size-4"/>Filters{count > 0 && ` (${count})`}
      </button>
      {(filters.query || count > 0) && <Link href={action} className="gallery-link px-1 text-sm">Clear all</Link>}
    </div>
    <div id={panel} hidden={!open} className="mt-3 border-t border-border pt-3">
      <div className="grid gap-3 text-sm font-semibold sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
        <label className="min-w-0">Collection<select name="category" defaultValue={filters.category ?? ""} className={field}><option value="">All collections</option>{categories.map(c => <option value={c.slug} key={c.slug}>{c.name}</option>)}</select></label>
        <label className="min-w-0">Availability<select name="availability" defaultValue={filters.availability ?? ""} className={field}><option value="">All pieces</option><option value="in-stock">In stock now</option><option value="ready">Ready-made</option><option value="made-to-order">Made to order</option></select></label>
        <label className="min-w-0">Sort by<select name="sort" defaultValue={filters.sort ?? "newest"} className={field}><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label>
        <label className="min-w-0">Minimum price (KES)<input type="number" min="0" step="0.01" name="minPrice" defaultValue={filters.minPrice} className={field}/></label>
        <label className="min-w-0">Maximum price (KES)<input type="number" min="0" step="0.01" name="maxPrice" defaultValue={filters.maxPrice} className={field}/></label>
        <button className="min-h-11 rounded border border-gallery-secondary px-3">Apply filters</button>
      </div>
      {filters.priceError && <p role="alert" className="mt-2 text-sm text-status-error">{filters.priceError}</p>}
    </div>
  </form>;
}
