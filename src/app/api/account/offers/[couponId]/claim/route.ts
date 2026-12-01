import { z } from "zod";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { claimCoupon } from "@/modules/notifications/offers";

export async function POST(request: Request, context: { params: Promise<{ couponId: string }> }) {
  try {
    assertSameOrigin(request);
    await claimCoupon(z.uuid().parse((await context.params).couponId));
    return Response.json({ data: { saved: true } });
  } catch (error) { return jsonError(error); }
}
