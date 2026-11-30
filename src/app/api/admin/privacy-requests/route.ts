import { adminJsonError } from "@/modules/admin/http";
import { listAdminPrivacyRequests } from "@/modules/admin/customer-service";

export async function GET() {
  try { return Response.json({ data: await listAdminPrivacyRequests() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
