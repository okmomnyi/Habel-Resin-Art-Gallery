import { z } from "zod";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { lateRefundSchema } from "@/modules/admin/schemas";
import { recordLateRefund } from "@/modules/payments/refunds";

export async function POST(request: Request, { params }: { params: Promise<{ orderId: string; refundId: string }> }) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { orderId, refundId } = z.object({ orderId: z.string().uuid(), refundId: z.string().uuid() }).parse(await params);
    const { refundReference } = await readAdminJson(request, value => lateRefundSchema.parse(value));
    const refund = await recordLateRefund(actor.userId, orderId, refundId, refundReference);
    return Response.json({ data: { id: refund.id, status: refund.status }, message: "External refund recorded. No payment was sent by the shop." });
  } catch (error) { return adminJsonError(error); }
}
