import { requireVerifiedCustomer } from "@/modules/identity/service";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { z } from "zod";
import { answerQuotation } from "@/modules/admin/service";
import { UnpayableTotalError } from "@/modules/checkout/pricing";

type Context = { params: Promise<{ quotationId: string }> };
export async function POST(request: Request, context: Context) {
  try { const actor = await requireVerifiedCustomer(); assertSameOrigin(request); const { quotationId } = await context.params; const body = z.object({ decision: z.enum(["ACCEPT", "DECLINE"]) }).parse(await readJson(request)); const data = await answerQuotation(actor.userId, quotationId, body.decision === "ACCEPT"); return Response.json({ data }); }
  catch (error) {
    if (error instanceof UnpayableTotalError) return Response.json({ error: { code: error.code, message: error.message } }, { status: 400 });
    if (error instanceof Error && error.message === "QUOTATION_NOT_FOUND") return Response.json({ error: { code: error.message, message: "Quotation not found." } }, { status: 404 });
    if (error instanceof Error && ["DEFAULT_ADDRESS_REQUIRED", "QUOTATION_UNAVAILABLE", "ORDER_STATE_CONFLICT"].includes(error.message)) return Response.json({ error: { code: error.message, message: error.message === "DEFAULT_ADDRESS_REQUIRED" ? "Add a default delivery address to your account before accepting this quotation." : "This quotation is no longer available." } }, { status: 409 });
    return jsonError(error);
  }
}
