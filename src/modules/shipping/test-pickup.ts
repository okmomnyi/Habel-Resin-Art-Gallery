export const testPickupCode = "checkout_test_pickup";
export const testProductSlugPrefix = "checkout-test-";

export function allowsTestPickup(products: readonly { slug: string }[]) {
  return products.length > 0 && products.every(product => product.slug.startsWith(testProductSlugPrefix));
}
