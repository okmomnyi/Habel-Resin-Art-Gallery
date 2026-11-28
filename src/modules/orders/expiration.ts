import { OrderStatus, PaymentStatus, ShipmentStatus, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { releaseStockInTransaction, type StockLine } from "@/modules/inventory/service";

/** Releases expired unpaid checkout reservations in an idempotent serializable transaction. */
export async function expirePendingOrders(now = new Date(), batchSize = 100): Promise<{ expired: number; checked: number }> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) throw new RangeError("Invalid order expiry batch size");
  const candidates = await prisma.order.findMany({
    where: { status: OrderStatus.PENDING_PAYMENT, paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] }, expiresAt: { lte: now } },
    select: { id: true }, orderBy: { expiresAt: "asc" }, take: batchSize,
  });
  let expired = 0;
  for (const candidate of candidates) {
    const didExpire = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: candidate.id }, include: { items: true } });
      if (!order || order.status !== OrderStatus.PENDING_PAYMENT || !order.expiresAt || order.expiresAt > now) return false;
      if (order.paymentStatus !== PaymentStatus.PENDING && order.paymentStatus !== PaymentStatus.FAILED) return false;
      const inFlight = await tx.payment.findFirst({ where: { orderId: order.id, status: PaymentStatus.PROCESSING }, select: { id: true } });
      if (inFlight) return false;
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING_PAYMENT, paymentStatus: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] }, expiresAt: { lte: now } },
        data: { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.CANCELLED },
      });
      if (changed.count !== 1) return false;
      const stockLines: StockLine[] = order.items.filter((item) => item.productId !== null).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity,
        productType: item.productTypeSnapshot, stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await releaseStockInTransaction(tx, { lines: stockLines, orderId: order.id });
      await tx.couponRedemption.deleteMany({ where: { orderId: order.id } });
      await tx.payment.updateMany({ where: { orderId: order.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.CANCELLED, failureCode: "ORDER_EXPIRED" } });
      await tx.shipment.updateMany({ where: { orderId: order.id, status: ShipmentStatus.PENDING }, data: { status: ShipmentStatus.CANCELLED } });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: order.status, newStatus: OrderStatus.CANCELLED, note: "Unpaid order expired; inventory and coupon reservation released" } });
      await tx.auditLog.create({ data: { action: "PENDING_ORDER_EXPIRED", entityType: "Order", entityId: order.id, beforeData: { status: order.status }, afterData: { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.CANCELLED } } });
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (didExpire) expired += 1;
  }
  return { expired, checked: candidates.length };
}
