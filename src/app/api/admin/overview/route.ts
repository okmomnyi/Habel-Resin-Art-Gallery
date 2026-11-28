import { adminJsonError } from "@/modules/admin/http";
import { requireAdminActor } from "@/modules/admin/auth";
import { dashboardOverview } from "@/modules/admin/service";

export async function GET() {
  try { await requireAdminActor(); return Response.json({ data: await dashboardOverview() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
