import { adminJsonError } from "@/modules/admin/http";
import { listAdminCustomRequests } from "@/modules/admin/service";

export async function GET() {
  try { return Response.json({ data: await listAdminCustomRequests() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
