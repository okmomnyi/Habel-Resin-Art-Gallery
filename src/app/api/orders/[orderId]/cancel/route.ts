import { OrderStatus, PaymentStatus, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { jsonError, assertSameOrigin } from "@/modules/identity/http";
import { requireVerifiedCustomer } from "@/modules/identity/service";
import { releaseStockInTransaction, type StockLine } from "@/modules/inventory/service";

export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  try {
    assertSameOrigin(request);
    const actor = await requireVerifiedCustomer();
    const { orderId } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId: actor.userId }, include: { items: true } });
      if (!order) return { ok: false as const, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
      if (order.status !== OrderStatus.PENDING_PAYMENT || order.paymentStatus !== PaymentStatus.PENDING) {
        return { ok: false as const, status: 409, code: "ORDER_NOT_CANCELLABLE", message: "Only an unpaid order can be cancelled here." };
      }
      const updated = await tx.order.updateMany({ where: { id: order.id, userId: actor.userId, status: OrderStatus.PENDING_PAYMENT, paymentStatus: PaymentStatus.PENDING }, data: { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.CANCELLED } });
      if (updated.count !== 1) return { ok: false as const, status: 409, code: "ORDER_STATE_CONFLICT", message: "The order changed while cancellation was being processed." };
      const stockLines: StockLine[] = order.items.filter((item) => item.productId).map((item) => ({
        productId: item.productId!, variantId: item.variantId, quantity: item.quantity,
        productType: item.productTypeSnapshot,
        stockTrackingEnabled: item.stockTrackingEnabledSnapshot,
      }));
      await releaseStockInTransaction(tx, { lines: stockLines, orderId: order.id, actorId: actor.userId });
      await tx.couponRedemption.deleteMany({ where: { orderId: order.id } });
      await tx.shipment.updateMany({ where: { orderId: order.id, status: { in: ["PENDING", "READY_FOR_DISPATCH"] } }, data: { status: "CANCELLED" } });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: order.status, newStatus: OrderStatus.CANCELLED, changedById: actor.userId, note: "Customer cancelled unpaid order" } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "CUSTOMER_CANCELLED_UNPAID_ORDER", entityType: "Order", entityId: order.id } });
      return { ok: true as const, orderNumber: order.orderNumber };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result.ok) return Response.json({ error: { code: result.code, message: result.message } }, { status: result.status });
    return Response.json({ data: { cancelled: true, orderNumber: result.orderNumber } });
  } catch (error) {
    return jsonError(error);
  }
}
