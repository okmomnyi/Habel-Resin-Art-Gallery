import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { deleteAddress, requireSignedInActor, updateAddress } from "@/modules/identity/service";

const schema = z.object({
  recipientName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(7).max(24).optional(),
  county: z.string().trim().min(2).max(100).optional(),
  town: z.string().trim().min(2).max(100).optional(),
  area: z.string().trim().max(120).optional(),
  street: z.string().trim().max(160).optional(),
  building: z.string().trim().max(160).optional(),
  deliveryInstructions: z.string().trim().max(500).optional(),
  isDefault: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide a field to update");

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireSignedInActor();
    const { id } = await context.params;
    const address = await updateAddress(actor, z.string().uuid().parse(id), schema.parse(await readJson(request)));
    return Response.json({ data: address });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireSignedInActor();
    const { id } = await context.params;
    await deleteAddress(actor, z.string().uuid().parse(id));
    return Response.json({ data: { deleted: true } });
  } catch (error) {
    return jsonError(error);
  }
}
