import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin } from "@/modules/admin/http";
import { restoreProduct } from "@/modules/admin/service";

type Context = { params: Promise<{ productId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { productId } = await context.params;
    return Response.json({ data: await restoreProduct(actor.userId, productId) });
  } catch (error) {
    return adminJsonError(error);
  }
}
