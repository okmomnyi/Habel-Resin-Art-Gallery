import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { couponPatchSchema } from "@/modules/admin/schemas";
import { publishAdminCoupon, setAdminCouponActive } from "@/modules/admin/service";

type Context = { params: Promise<{ couponId: string }> };
export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { couponId } = await context.params;
    const input = await readAdminJson(request, (value) => couponPatchSchema.parse(value));
    const data = "published" in input ? await publishAdminCoupon(actor.userId, couponId, input.published)
      : await setAdminCouponActive(actor.userId, couponId, input.isActive);
    return Response.json({ data });
  } catch (error) { return adminJsonError(error); }
}
