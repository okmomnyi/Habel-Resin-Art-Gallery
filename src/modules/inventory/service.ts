import { InventoryMovementType, InventoryReferenceType, Prisma, PrismaClient, ProductType } from "@/generated/prisma";
import { inventorySelector } from "./domain";

export interface StockLine { productId: string; variantId?: string | null; quantity: number; productType: ProductType; stockTrackingEnabled: boolean }
// Reserve, release and settle overlapping carts in the same row-lock order.
function lockOrder(lines: readonly StockLine[]) {
  return [...lines].sort((a, b) => a.productId.localeCompare(b.productId) || (a.variantId ?? "").localeCompare(b.variantId ?? ""));
}
function validateLine(line: StockLine): void {
  if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new RangeError("Quantity must be a positive integer");
  if (!line.productId) throw new TypeError("Product id is required");
}

function inventoryWhere(productId: string, variantId?: string | null): Prisma.Sql {
  const selector = inventorySelector(productId, variantId);
  return selector.variantId
    ? Prisma.sql`"variant_id" = ${selector.variantId}::uuid AND "product_id" IS NULL`
    : Prisma.sql`"product_id" = ${selector.productId}::uuid AND "variant_id" IS NULL`;
}

/** Atomically reserves all ready-made stock lines and records matching movements. Call inside a transaction for order creation. */
export async function reserveStockInTransaction(
  tx: Prisma.TransactionClient,
  input: { lines: readonly StockLine[]; orderId: string; actorId?: string },
): Promise<void> {
  for (const line of lockOrder(input.lines)) {
    validateLine(line);
    if (line.productType !== ProductType.READY_MADE || !line.stockTrackingEnabled) continue;
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "inventory"
      SET "quantity_reserved" = "quantity_reserved" + ${line.quantity}, "updated_at" = NOW()
      WHERE ${inventoryWhere(line.productId, line.variantId)}
        AND "quantity_on_hand" - "quantity_reserved" >= ${line.quantity}
      RETURNING "id"
    `);
    if (rows.length !== 1) throw new Error(`INSUFFICIENT_STOCK:${line.productId}`);
    await tx.inventoryMovement.create({ data: {
      productId: line.productId,
      variantId: line.variantId ?? null,
      movementType: InventoryMovementType.RESERVATION,
      quantity: line.quantity,
      referenceType: InventoryReferenceType.ORDER,
      referenceId: input.orderId,
      reason: "Stock reserved for pending order",
      createdById: input.actorId,
    } });
  }
}

/** Releases an outstanding order reservation; the caller must also guard the order/payment state transition. */
export async function releaseStockInTransaction(tx: Prisma.TransactionClient, input: { lines: readonly StockLine[]; orderId: string; actorId?: string }): Promise<void> {
  for (const line of lockOrder(input.lines)) {
    validateLine(line);
    if (line.productType !== ProductType.READY_MADE || !line.stockTrackingEnabled) continue;
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "inventory"
      SET "quantity_reserved" = "quantity_reserved" - ${line.quantity}, "updated_at" = NOW()
      WHERE ${inventoryWhere(line.productId, line.variantId)}
        AND "quantity_reserved" >= ${line.quantity}
      RETURNING "id"
    `);
    if (rows.length !== 1) throw new Error(`RESERVATION_NOT_FOUND:${line.productId}`);
    await tx.inventoryMovement.create({ data: {
      productId: line.productId,
      variantId: line.variantId ?? null,
      movementType: InventoryMovementType.RELEASE,
      quantity: -line.quantity,
      referenceType: InventoryReferenceType.ORDER,
      referenceId: input.orderId,
      reason: "Pending order reservation released",
      createdById: input.actorId,
    } });
  }
}

/** Converts reservations into a sale after a verified successful payment. */
export async function consumeReservationInTransaction(tx: Prisma.TransactionClient, input: { lines: readonly StockLine[]; orderId: string }): Promise<void> {
  for (const line of lockOrder(input.lines)) {
    validateLine(line);
    if (line.productType !== ProductType.READY_MADE || !line.stockTrackingEnabled) continue;
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "inventory"
      SET "quantity_on_hand" = "quantity_on_hand" - ${line.quantity},
          "quantity_reserved" = "quantity_reserved" - ${line.quantity}, "updated_at" = NOW()
      WHERE ${inventoryWhere(line.productId, line.variantId)}
        AND "quantity_reserved" >= ${line.quantity}
        AND "quantity_on_hand" >= ${line.quantity}
      RETURNING "id"
    `);
    if (rows.length !== 1) throw new Error(`RESERVATION_NOT_FOUND:${line.productId}`);
    await tx.inventoryMovement.create({ data: {
      productId: line.productId,
      variantId: line.variantId ?? null,
      movementType: InventoryMovementType.SALE,
      quantity: -line.quantity,
      referenceType: InventoryReferenceType.ORDER,
      referenceId: input.orderId,
      reason: "Paid order fulfilled from reserved stock",
    } });
  }
}

/** Inventory adjustment is an explicit movement, never a silent quantity overwrite. */
export async function adjustInventoryInTransaction(tx: Prisma.TransactionClient, input: {
  productId: string; variantId?: string | null; delta: number; reason: string; actorId: string;
}): Promise<void> {
  if (!Number.isSafeInteger(input.delta) || input.delta === 0 || !input.reason.trim()) throw new RangeError("A nonzero integer delta and reason are required");
  const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    UPDATE "inventory"
    SET "quantity_on_hand" = "quantity_on_hand" + ${input.delta}, "updated_at" = NOW()
    WHERE ${inventoryWhere(input.productId, input.variantId)}
      AND "quantity_on_hand" + ${input.delta} >= "quantity_reserved"
    RETURNING "id"
  `);
  if (rows.length !== 1) throw new Error("INVENTORY_ADJUSTMENT_WOULD_VIOLATE_RESERVATIONS");
  await tx.inventoryMovement.create({ data: {
    productId: input.productId, variantId: input.variantId ?? null,
    movementType: InventoryMovementType.ADJUSTMENT, quantity: input.delta,
    referenceType: InventoryReferenceType.ADJUSTMENT, reason: input.reason.trim(), createdById: input.actorId,
  } });
}

export async function withInventoryTransaction<T>(client: PrismaClient, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return client.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
