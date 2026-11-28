import { z } from "zod";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError, assertSameOrigin, readAdminJson } from "@/modules/admin/http";
import { updatePrivacyRequest } from "@/modules/admin/customer-service";

const schema = z.object({ status: z.enum(["IN_PROGRESS", "COMPLETED", "REJECTED"]), resolution: z.string().trim().max(2000).optional() }).strict();
type Context = { params: Promise<{ requestId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAdminActor();
    assertSameOrigin(request);
    const { requestId } = await context.params;
    const input = await readAdminJson(request, (value) => schema.parse(value));
    const data = await updatePrivacyRequest(actor.userId, requestId, input);
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
