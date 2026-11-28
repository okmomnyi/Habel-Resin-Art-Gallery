import { z } from "zod";
import { jsonError, readJson, assertSameOrigin } from "@/modules/identity/http";
import { createAddress, listAddresses, requireSignedInActor } from "@/modules/identity/service";

const schema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  county: z.string().trim().min(2).max(100),
  town: z.string().trim().min(2).max(100),
  area: z.string().trim().max(120).optional(),
  street: z.string().trim().max(160).optional(),
  building: z.string().trim().max(160).optional(),
  deliveryInstructions: z.string().trim().max(500).optional(),
  isDefault: z.boolean().optional(),
}).strict();

export async function GET() {
  try {
    const actor = await requireSignedInActor();
    return Response.json({ data: await listAddresses(actor) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireSignedInActor();
    const address = await createAddress(actor, schema.parse(await readJson(request)));
    return Response.json({ data: address }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
