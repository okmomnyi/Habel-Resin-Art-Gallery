import assert from "node:assert/strict";
import test from "node:test";
import { catalogHref, readCatalogFilters, readPage } from "../../src/modules/catalog/filters.ts";

test("account results keep combined search, stock, collection and price filters when opening the shop", () => {
  const filters = readCatalogFilters({ q: ["  fern & resin  ", "ignored"], category: "checkout-tests", availability: "in-stock", sort: "price-desc" });
  const shop = new URL(catalogHref("/shop", filters), "http://localhost");
  assert.equal(shop.pathname, "/shop");
  assert.deepEqual(Object.fromEntries(shop.searchParams), { q: "fern & resin", category: "checkout-tests", availability: "in-stock", sort: "price-desc" });
  assert.equal(catalogHref("/account", filters), `/account${shop.search}`);
});

test("page links retain inclusive price bounds and flag invalid ranges", () => {
  const filters = readCatalogFilters({ minPrice: "0", maxPrice: "49.99", sort: "price-asc" });
  const page = new URL(catalogHref("/shop", filters, 3), "https://example.invalid");
  assert.deepEqual(Object.fromEntries(page.searchParams), { sort: "price-asc", minPrice: "0", maxPrice: "49.99", page: "3" });
  assert.equal(readPage("9999999999999"), 1);
  assert.ok(readCatalogFilters({ minPrice: "50", maxPrice: "49.99" }).priceError);
  assert.ok(readCatalogFilters({ maxPrice: "1e10" }).priceError);
});

test("blank and unsupported controls reset to the unfiltered catalogue", () => {
  assert.equal(catalogHref("/account", readCatalogFilters({ q: "  ", category: "", availability: "unknown", sort: "invalid" })), "/account");
  assert.equal(readCatalogFilters({ q: "x".repeat(90) }).query?.length, 80);
});
