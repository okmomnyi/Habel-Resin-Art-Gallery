import { requireVerifiedCustomer } from "@/modules/identity/service";
import { jsonError } from "@/modules/identity/http";
import { prisma } from "@/lib/db";

export async function GET() {
  try { const actor = await requireVerifiedCustomer(); const data = await prisma.customRequest.findMany({ where: { userId: actor.userId }, include: { quotations: { where: { status: { not: "DRAFT" } }, omit: { createdById: true }, orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } }); return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return jsonError(error); }
}
