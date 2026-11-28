import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError } from "@/modules/admin/http";
import { listAdminCustomRequests } from "@/modules/admin/service";

export async function GET() {
  try { await requireAdminActor(); return Response.json({ data: await listAdminCustomRequests() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
