import { z } from "zod";
import { requireAdmin } from "@/lib/security/authorization";
import { customOrderInvoice } from "@/modules/communications/receipts";
import { jsonError } from "@/modules/identity/http";
import { getCurrentActor, IdentityError } from "@/modules/identity/service";

export async function GET(_request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  try {
    const actor = await getCurrentActor();
    if (!actor) throw new IdentityError("UNAUTHENTICATED", "Sign in to download an invoice.", 401);
    if (actor.role === "ADMIN") requireAdmin(actor);
    const id = z.string().uuid().parse((await params).orderId);
    const invoice = await customOrderInvoice(id, actor.role === "CUSTOMER" ? actor.userId : undefined);
    if (!invoice) throw new IdentityError("NOT_FOUND", "No custom artwork invoice is available for this order.", 404);
    return new Response(new Uint8Array(invoice.bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${encodeURIComponent(invoice.filename)}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return jsonError(error); }
}
