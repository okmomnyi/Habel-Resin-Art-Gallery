import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { manualShipmentSchema } from "@/modules/admin/schemas";
import { saveAdminManualShipment } from "@/modules/admin/service";

type Context = { params: Promise<{ orderId: string }> };
export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor(); assertSameOrigin(request); const { orderId } = await context.params;
    const body = await readAdminJson(request, (value) => manualShipmentSchema.parse(value));
    if (body.proofOfDeliveryUrl) throw new Error("UPLOAD_STORAGE_REQUIRED");
    const data = await saveAdminManualShipment(actor.userId, orderId, { courierName: body.courierName, deliveryCost: body.deliveryCost, trackingNumber: body.trackingNumber, trackingUrl: body.trackingUrl, status: body.status, dispatchedAt: body.dispatchedAt ? new Date(body.dispatchedAt) : undefined, proofOfDeliveryUrl: undefined }, body.shipmentId);
    return Response.json({ data }, { status: 201 });
  } catch (error) { return adminJsonError(error); }
}
