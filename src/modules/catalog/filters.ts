export type CatalogFilters = {
  query?: string;
  category?: string;
  availability?: "in-stock" | "ready" | "made-to-order";
  sort?: "newest" | "price-asc" | "price-desc";
  minPrice?: string;
  maxPrice?: string;
  priceError?: string;
};

export type CatalogSearchParams = Partial<Record<"q" | "category" | "availability" | "sort" | "minPrice" | "maxPrice" | "page", string | string[]>>;

export function readPage(value?: string | string[]) {
  const text = Array.isArray(value) ? value[0] : value;
  return text && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : 1;
}

export function readCatalogFilters(params: CatalogSearchParams): CatalogFilters {
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const availability = first(params.availability);
  const sort = first(params.sort);
  const minPrice = first(params.minPrice)?.trim() || undefined, maxPrice = first(params.maxPrice)?.trim() || undefined;
  const valid = /^(0|[1-9]\d{0,9})(\.\d{1,2})?$/;
  const priceError = [minPrice, maxPrice].some(p => p !== undefined && !valid.test(p)) ? "Enter a non-negative KES price with at most two decimal places."
    : minPrice && maxPrice && Number(minPrice) > Number(maxPrice) ? "Minimum price cannot exceed maximum price." : undefined;
  return {
    minPrice, maxPrice, priceError,
    query: first(params.q)?.trim().slice(0, 80) || undefined,
    category: first(params.category)?.trim() || undefined,
    availability: availability === "in-stock" || availability === "ready" || availability === "made-to-order" ? availability : undefined,
    sort: sort === "price-asc" || sort === "price-desc" ? sort : "newest",
  };
}

export function catalogHref(path: "/shop" | "/account" | "/search", filters: CatalogFilters, page = 1) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.category) params.set("category", filters.category);
  if (filters.availability) params.set("availability", filters.availability);
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}
