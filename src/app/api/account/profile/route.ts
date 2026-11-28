import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { getAccount, requireSignedInActor, updateProfile } from "@/modules/identity/service";

const schema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.union([z.string().trim().min(7).max(24), z.literal(""), z.null()]).optional(),
}).strict().refine((value) => value.name !== undefined || value.phone !== undefined, "Provide a profile field to update");

export async function GET() {
  try {
    return Response.json({ data: await getAccount() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireSignedInActor();
    const input = schema.parse(await readJson(request));
    const profile = await updateProfile(actor, { name: input.name, phone: input.phone });
    return Response.json({ data: profile });
  } catch (error) {
    return jsonError(error);
  }
}
