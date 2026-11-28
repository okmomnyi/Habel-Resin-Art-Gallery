import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { couponCreateSchema } from "@/modules/admin/schemas";
import { createAdminCoupon, listAdminCoupons } from "@/modules/admin/service";

export async function GET() {
  try {
    await requireAdminActor();
    const data = await listAdminCoupons();
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const input = await readAdminJson(request, (value) => couponCreateSchema.parse(value));
    const data = await createAdminCoupon(actor.userId, input);
    return Response.json({ data }, { status: 201 });
  } catch (error) { return adminJsonError(error); }
}
