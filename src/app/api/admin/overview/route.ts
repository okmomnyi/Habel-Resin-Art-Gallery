import { adminJsonError } from "@/modules/admin/http";
import { dashboardOverview } from "@/modules/admin/service";

export async function GET() {
  try { return Response.json({ data: await dashboardOverview() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
