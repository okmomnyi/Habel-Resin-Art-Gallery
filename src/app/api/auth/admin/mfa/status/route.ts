import { jsonError } from "@/modules/identity/http";
import { getAdminMfaStatus } from "@/modules/identity/service";

export async function GET() {
  try {
    return Response.json({ data: await getAdminMfaStatus() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
