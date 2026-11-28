import { ExternalSalesChannel } from "@/generated/prisma";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson, AdminError } from "@/modules/admin/http";
import { externalSaleSchema } from "@/modules/admin/schemas";
import { recordAdminExternalSale } from "@/modules/admin/service";

export async function POST(request: Request) {
  try {
    const actor = await requireAdminActor(); assertSameOrigin(request);
    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 200) throw new AdminError("IDEMPOTENCY_KEY_REQUIRED", "A valid idempotency key is required", 400);
    const body = await readAdminJson(request, (value) => externalSaleSchema.parse(value));
    const data = await recordAdminExternalSale(actor.userId, idempotencyKey, { ...body, channel: body.channel as ExternalSalesChannel, soldAt: new Date(body.soldAt), createdById: actor.userId, idempotencyKey, items: body.items });
    return Response.json({ data }, { status: 201 });
  } catch (error) { return adminJsonError(error); }
}
