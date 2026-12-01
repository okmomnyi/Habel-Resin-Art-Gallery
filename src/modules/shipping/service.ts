import { Prisma, PrismaClient, ShipmentStatus } from "@/generated/prisma";
import { parseKes } from "../orders/money";
import { ManualShipmentRecord } from "./contracts";
import { queueCommerceMail } from "@/modules/communications/commerce-mail";

const transitions: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  PENDING: ["READY_FOR_DISPATCH", "BOOKED", "CANCELLED"],
  READY_FOR_DISPATCH: ["BOOKED", "CANCELLED"],
  BOOKED: ["DISPATCHED", "CANCELLED", "FAILED"],
  DISPATCHED: ["IN_TRANSIT", "DELIVERED", "FAILED", "RETURNED"],
  IN_TRANSIT: ["DELIVERED", "FAILED", "RETURNED"],
  DELIVERED: [], FAILED: ["BOOKED", "CANCELLED"], CANCELLED: [], RETURNED: [],
};

function safeHttpUrl(value?: string): string | undefined {
  if (!value) return undefined;
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("INVALID_TRACKING_URL");
  return url.toString();
}

/** Admin handler must call requireAdmin before using this manual courier fallback. */
export async function recordManualShipment(client: PrismaClient, input: {
  orderId: string; actorId: string; shipmentId?: string; record: ManualShipmentRecord;
}) {
  return client.$transaction((tx) => recordManualShipmentInTransaction(tx, input), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function recordManualShipmentInTransaction(tx: Prisma.TransactionClient, input: {
  orderId: string; actorId: string; shipmentId?: string; record: ManualShipmentRecord;
}) {
  if (!input.record.courierName.trim()) throw new Error("COURIER_NAME_REQUIRED");
  parseKes(input.record.deliveryCost);
  const trackingUrl = safeHttpUrl(input.record.trackingUrl);
  const proofOfDeliveryUrl = safeHttpUrl(input.record.proofOfDeliveryUrl);
  const status = input.record.status as ShipmentStatus;
  const order = await tx.order.findUnique({ where: { id: input.orderId }, select: { id: true, status: true, userId: true } });
  if (!order) throw new Error("ORDER_NOT_FOUND");
  const shipment = input.shipmentId ? await tx.shipment.findFirst({ where: { id: input.shipmentId, orderId: order.id } }) : null;
  if (input.shipmentId && !shipment) throw new Error("SHIPMENT_NOT_FOUND");
  if (shipment && shipment.status !== status && !transitions[shipment.status].includes(status)) throw new Error(`INVALID_SHIPMENT_TRANSITION:${shipment.status}:${status}`);
  const data = {
    courierName: input.record.courierName.trim(), trackingNumber: input.record.trackingNumber?.trim() || null,
    trackingUrl: trackingUrl ?? null, shippingCost: input.record.deliveryCost, status,
    dispatchedAt: input.record.dispatchedAt, proofOfDeliveryUrl,
    deliveredAt: status === ShipmentStatus.DELIVERED ? new Date() : undefined,
  };
  const saved = shipment
    ? await tx.shipment.update({ where: { id: shipment.id }, data })
    : await tx.shipment.create({ data: { orderId: order.id, ...data } });
  const audit = await tx.auditLog.create({ data: {
    actorId: input.actorId, action: shipment ? "SHIPMENT_UPDATED" : "SHIPMENT_CREATED", entityType: "Shipment", entityId: saved.id,
    beforeData: shipment ? { status: shipment.status, trackingNumber: shipment.trackingNumber } : Prisma.JsonNull,
    afterData: { status: saved.status, courierName: saved.courierName, trackingNumber: saved.trackingNumber },
  } });
  if (shipment?.status !== saved.status || shipment.trackingNumber !== saved.trackingNumber || shipment.trackingUrl !== saved.trackingUrl) {
    const event = saved.status === "DISPATCHED" ? "dispatch" : saved.status === "DELIVERED" ? "delivered" : "tracking";
    await queueCommerceMail(tx, `${event}:${audit.id}`, order.userId, order.id, { shipmentId: saved.id, status: saved.status, title: "Shipment update",
      message: `The studio recorded shipment status: ${saved.status.toLowerCase().replaceAll("_", " ")}. Check the order for the current tracking details.` });
  }
  return saved;
}
