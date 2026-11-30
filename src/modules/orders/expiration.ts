import { PaymentStatus, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { releaseStockInTransaction } from "@/modules/inventory/service";
import { RESERVATION_MS } from "./reservation";

function due(now: Date): Prisma.OrderWhereInput {
  return {
    status: "PENDING_PAYMENT",
    paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING, PaymentStatus.FAILED] },
    OR: [{ expiresAt: { lte: now } }, { createdAt: { lte: new Date(now.getTime() - RESERVATION_MS) } }],
  };
}

/** Claim the order before touching inventory. A competing expiry, cancellation or payment can win only once. */
export async function expireOrderInTransaction(tx: Prisma.TransactionClient, id: string, now: Date) {
  const changed = await tx.order.updateMany({ where: { id, ...due(now) }, data: { status: "CANCELLED", paymentStatus: "CANCELLED" } });
  if (!changed.count) return false;
  const items = await tx.orderItem.findMany({ where: { orderId: id } });
  await releaseStockInTransaction(tx, { orderId: id, lines: items.flatMap(item => item.productId ? [{
    productId: item.productId, variantId: item.variantId, quantity: item.quantity, productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
  }] : []) });
  await tx.couponRedemption.deleteMany({ where: { orderId: id } });
  // Keep the provider reference so a later verified charge can be reconciled without selling these units.
  await tx.payment.updateMany({ where: { orderId: id, status: { in: ["PENDING", "PROCESSING"] } }, data: { status: "CANCELLED", failureCode: "ORDER_EXPIRED" } });
  await tx.shipment.updateMany({ where: { orderId: id, status: { in: ["PENDING", "READY_FOR_DISPATCH"] } }, data: { status: "CANCELLED" } });
  await tx.orderStatusHistory.create({ data: { orderId: id, oldStatus: "PENDING_PAYMENT", newStatus: "CANCELLED", note: "Ten-minute payment window expired; reservation released." } });
  await tx.auditLog.create({ data: { action: "PENDING_ORDER_EXPIRED", entityType: "Order", entityId: id } });
  return true;
}

export async function expirePendingOrders(now = new Date(), batchSize = 100, scope: Prisma.OrderWhereInput = {}) {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) throw new RangeError("Invalid order expiry batch size");
  const candidates = await prisma.order.findMany({
    where: { AND: [scope, due(now)] }, select: { id: true }, orderBy: [{ expiresAt: "asc" }, { id: "asc" }], take: batchSize,
  });
  let expired = 0;
  for (const { id } of candidates) {
    if (await prisma.$transaction(tx => expireOrderInTransaction(tx, id, now), { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })) expired++;
  }
  return { expired, checked: candidates.length };
}

/** The next stock read or checkout must not have to wait for the maintenance job. */
export async function releaseDueReservations(scope: Prisma.OrderWhereInput = {}) {
  const now = new Date();
  while ((await expirePendingOrders(now, 100, scope)).checked === 100) {
    // Drain all holds already due at this fixed cutoff, not newly arriving orders.
  }
}
