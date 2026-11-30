import { randomUUID } from "node:crypto";
import { ExternalSalesChannel, InventoryMovementType, InventoryReferenceType, Prisma, PrismaClient, ProductType } from "@/generated/prisma";
import { formatKes, multiplyKes, parseKes } from "../orders/money";

export interface ExternalSaleLineInput { productId: string; variantId?: string | null; quantity: number; unitPrice: string }
export interface RecordExternalSaleInput {
  idempotencyKey: string;
  channel: ExternalSalesChannel;
  createdById: string;
  soldAt: Date;
  notes?: string;
  items: readonly ExternalSaleLineInput[];
}

/** Records an offline sale and deducts all ready-made stock atomically with movement history. */
export async function recordExternalSale(client: PrismaClient, input: RecordExternalSaleInput) {
  return client.$transaction((tx) => recordExternalSaleInTransaction(tx, input), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function recordExternalSaleInTransaction(tx: Prisma.TransactionClient, input: RecordExternalSaleInput) {
  if (!input.items.length) throw new RangeError("At least one product is required");
  if (input.idempotencyKey.length < 16 || input.idempotencyKey.length > 200) throw new RangeError("A valid idempotency key is required");
  if (!Number.isFinite(input.soldAt.getTime())) throw new RangeError("Invalid sale date");
  const seen = new Set<string>();
  const prepared: Array<{
    productId: string; variantId: string | null; quantity: number; unitPrice: string; lineTotal: string;
    productNameSnapshot: string; skuSnapshot: string;
  }> = [];
  let total = 0n;

  for (const line of input.items) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new RangeError("Quantity must be a positive integer");
    const variantId = line.variantId ?? null;
    const key = `${line.productId}:${variantId ?? "base"}`;
    if (seen.has(key)) throw new RangeError("Duplicate product lines must be combined");
    seen.add(key);
    const product = await tx.product.findUnique({ where: { id: line.productId }, select: {
      id: true, name: true, sku: true, productType: true, stockTrackingEnabled: true,
      inventory: { where: { variantId: null }, select: { id: true } },
      variants: { where: { id: { in: variantId ? [variantId] : [] } }, select: { sku: true, inventory: { select: { id: true } } } },
    } });
    if (!product) throw new Error(`PRODUCT_NOT_FOUND:${line.productId}`);
    if (product.productType !== ProductType.READY_MADE || !product.stockTrackingEnabled) throw new Error(`PRODUCT_NOT_STOCK_TRACKED:${line.productId}`);
    let skuSnapshot = product.sku;
    if (variantId) {
      const variant = product.variants[0];
      if (!variant?.inventory) throw new Error(`VARIANT_INVENTORY_NOT_FOUND:${variantId}`);
      skuSnapshot = variant.sku;
    } else if (product.inventory.length === 0) {
      throw new Error(`INVENTORY_NOT_FOUND:${line.productId}`);
    }
    const unit = parseKes(line.unitPrice);
    const lineTotal = multiplyKes(unit, line.quantity);
    total += lineTotal;
    prepared.push({ productId: line.productId, variantId, quantity: line.quantity, unitPrice: formatKes(unit), lineTotal: formatKes(lineTotal), productNameSnapshot: product.name, skuSnapshot });
  }

  const existing = await tx.externalSale.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { items: true } });
  if (existing) {
    const requested = [...prepared].sort((a, b) => `${a.productId}:${a.variantId ?? ""}`.localeCompare(`${b.productId}:${b.variantId ?? ""}`));
    const saved = [...existing.items].sort((a, b) => `${a.productId}:${a.variantId ?? ""}`.localeCompare(`${b.productId}:${b.variantId ?? ""}`));
    const sameLines = requested.length === saved.length && requested.every((line, index) => {
      const row = saved[index];
      return row.productId === line.productId && row.variantId === line.variantId && row.quantity === line.quantity && row.unitPrice.toFixed(2) === line.unitPrice;
    });
    const sameRequest = existing.createdById === input.createdById && existing.channel === input.channel && existing.soldAt.getTime() === input.soldAt.getTime() && (existing.notes ?? "") === (input.notes?.trim() || "") && existing.sellingPriceTotal.toFixed(2) === formatKes(total) && sameLines;
    if (!sameRequest) throw new Error("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_SALE");
    return existing;
  }

  const sale = await tx.externalSale.create({ data: {
    saleReference: `EXT-${randomUUID()}`,
    idempotencyKey: input.idempotencyKey,
    channel: input.channel,
    sellingPriceTotal: formatKes(total),
    currency: "KES",
    notes: input.notes?.trim() || undefined,
    createdById: input.createdById,
    soldAt: input.soldAt,
    items: { create: prepared.map((item) => ({
      productId: item.productId, variantId: item.variantId, productNameSnapshot: item.productNameSnapshot,
      skuSnapshot: item.skuSnapshot, quantity: item.quantity, unitPrice: item.unitPrice, lineTotal: item.lineTotal,
    })) },
  } });

  for (const item of prepared) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "inventory"
      SET "quantity_on_hand" = "quantity_on_hand" - ${item.quantity}, "updated_at" = NOW()
      WHERE ((${item.variantId}::uuid IS NULL AND "product_id" = ${item.productId}::uuid AND "variant_id" IS NULL)
        OR (${item.variantId}::uuid IS NOT NULL AND "variant_id" = ${item.variantId}::uuid AND "product_id" IS NULL))
        AND "quantity_on_hand" - "quantity_reserved" >= ${item.quantity}
      RETURNING "id"
    `);
    if (rows.length !== 1) throw new Error(`INSUFFICIENT_STOCK:${item.productId}`);
    await tx.inventoryMovement.create({ data: {
      productId: item.productId,
      variantId: item.variantId,
      movementType: InventoryMovementType.SALE,
      quantity: -item.quantity,
      referenceType: InventoryReferenceType.EXTERNAL_SALE,
      referenceId: sale.id,
      reason: `External sale via ${input.channel}`,
      createdById: input.createdById,
    } });
  }
  return sale;
}
