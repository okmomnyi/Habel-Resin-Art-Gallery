import { prisma } from "@/lib/db";
import { requireVerifiedCustomer } from "@/modules/identity/service";
import { jsonError } from "@/modules/identity/http";

export async function GET() {
  try { const actor = await requireVerifiedCustomer(); const data = await prisma.returnRequest.findMany({ where: { userId: actor.userId }, include: { order: { select: { orderNumber: true } } }, orderBy: { submittedAt: "desc" } }); return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return jsonError(error); }
}
