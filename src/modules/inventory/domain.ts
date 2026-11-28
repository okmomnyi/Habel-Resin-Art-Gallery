export interface InventorySnapshot {
  quantityOnHand: number;
  quantityReserved: number;
}

export type InventorySelector = { productId: string; variantId: null } | { productId: null; variantId: string };

/** Inventory rows are XOR keyed: base rows use productId; variant rows use variantId. */
export function inventorySelector(productId: string, variantId?: string | null): InventorySelector {
  if (!productId) throw new TypeError("Product id is required");
  return variantId ? { productId: null, variantId } : { productId, variantId: null };
}

export function availableQuantity(inventory: InventorySnapshot): number {
  assertInventory(inventory);
  return inventory.quantityOnHand - inventory.quantityReserved;
}

export function assertCanReserve(inventory: InventorySnapshot, quantity: number): void {
  assertQuantity(quantity);
  if (availableQuantity(inventory) < quantity) throw new Error("INSUFFICIENT_STOCK");
}

export function assertCanSell(inventory: InventorySnapshot, quantity: number): void {
  assertQuantity(quantity);
  if (availableQuantity(inventory) < quantity) throw new Error("INSUFFICIENT_STOCK");
}

function assertInventory(inventory: InventorySnapshot): void {
  if (!Number.isSafeInteger(inventory.quantityOnHand) || !Number.isSafeInteger(inventory.quantityReserved) || inventory.quantityOnHand < 0 || inventory.quantityReserved < 0 || inventory.quantityReserved > inventory.quantityOnHand) {
    throw new Error("INVALID_INVENTORY_STATE");
  }
}

function assertQuantity(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new RangeError("Quantity must be a positive integer");
}
