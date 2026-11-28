import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError } from "@/modules/admin/http";
import { listAdminCustomers } from "@/modules/admin/customer-service";

export async function GET(request: Request) {
  try {
    await requireAdminActor();
    const q = new URL(request.url).searchParams.get("q") ?? undefined;
    return Response.json({ data: await listAdminCustomers(q) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
