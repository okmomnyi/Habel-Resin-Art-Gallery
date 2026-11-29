import assert from "node:assert/strict";
import test from "node:test";
import { catalogHref, readCatalogFilters } from "../../src/modules/catalog/filters.ts";

test("account results keep combined search, stock, collection and price filters when opening the shop", () => {
  const filters = readCatalogFilters({ q: ["  fern & resin  ", "ignored"], category: "checkout-tests", availability: "in-stock", sort: "price-desc" });
  const shop = new URL(catalogHref("/shop", filters), "http://localhost");
  assert.equal(shop.pathname, "/shop");
  assert.deepEqual(Object.fromEntries(shop.searchParams), { q: "fern & resin", category: "checkout-tests", availability: "in-stock", sort: "price-desc" });
  assert.equal(catalogHref("/account", filters), `/account${shop.search}`);
});

test("blank and unsupported controls reset to the unfiltered catalogue", () => {
  assert.equal(catalogHref("/account", readCatalogFilters({ q: "  ", category: "", availability: "unknown", sort: "invalid" })), "/account");
  assert.equal(readCatalogFilters({ q: "x".repeat(90) }).query?.length, 80);
});
