import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { shippingCreateSchema } from "@/modules/shipping/admin-schemas";
import { createAdminShippingOption, listAdminShippingOptions } from "@/modules/shipping/admin-service";

export async function GET() {
  try { await requireAdminActor(); return Response.json({ data: await listAdminShippingOptions() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const input = await readAdminJson(request, (value) => shippingCreateSchema.parse(value));
    return Response.json({ data: await createAdminShippingOption(actor.userId, input) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
