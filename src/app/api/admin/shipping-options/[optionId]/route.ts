import { z } from "zod";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { shippingPatchSchema } from "@/modules/shipping/admin-schemas";
import { updateAdminShippingOption } from "@/modules/shipping/admin-service";

const paramsSchema = z.object({ optionId: z.string().uuid() });
type Context = { params: Promise<{ optionId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { optionId } = paramsSchema.parse(await context.params);
    const input = await readAdminJson(request, (value) => shippingPatchSchema.parse(value));
    return Response.json({ data: await updateAdminShippingOption(actor.userId, optionId, input) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
