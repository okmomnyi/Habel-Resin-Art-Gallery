import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError } from "@/modules/admin/http";
import { listAdminPrivacyRequests } from "@/modules/admin/customer-service";

export async function GET() {
  try { await requireAdminActor(); return Response.json({ data: await listAdminPrivacyRequests() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
