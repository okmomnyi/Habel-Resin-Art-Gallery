export type CatalogFilters = {
  query?: string;
  category?: string;
  availability?: "in-stock" | "ready" | "made-to-order";
  sort?: "newest" | "price-asc" | "price-desc";
};

export type CatalogSearchParams = Partial<Record<"q" | "category" | "availability" | "sort", string | string[]>>;

export function readCatalogFilters(params: CatalogSearchParams): CatalogFilters {
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const availability = first(params.availability);
  const sort = first(params.sort);
  return {
    query: first(params.q)?.trim().slice(0, 80) || undefined,
    category: first(params.category)?.trim() || undefined,
    availability: availability === "in-stock" || availability === "ready" || availability === "made-to-order" ? availability : undefined,
    sort: sort === "price-asc" || sort === "price-desc" ? sort : "newest",
  };
}

export function catalogHref(path: "/shop" | "/account", filters: CatalogFilters) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.category) params.set("category", filters.category);
  if (filters.availability) params.set("availability", filters.availability);
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  return params.size ? `${path}?${params}` : path;
}
