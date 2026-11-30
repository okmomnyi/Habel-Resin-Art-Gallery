import { adminJsonError } from "@/modules/admin/http";
import { listAdminReturns } from "@/modules/admin/service";

export async function GET() {
  try { return Response.json({ data: await listAdminReturns() }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return adminJsonError(error); }
}
