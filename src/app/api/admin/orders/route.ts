import { OrderStatus } from "@/generated/prisma";
import { requireAdminActor } from "@/modules/admin/auth";
import { adminJsonError } from "@/modules/admin/http";
import { listAdminOrders } from "@/modules/admin/service";

export async function GET(request: Request) {
  try {
    await requireAdminActor(); const params = new URL(request.url).searchParams;
    const query = params.get("q")?.slice(0, 100); const rawStatus = params.get("status");
    const allowed = Object.values(OrderStatus) as string[];
    if (rawStatus && !allowed.includes(rawStatus)) return Response.json({ error: { code: "INVALID_STATUS", message: "Unknown order status" } }, { status: 400 });
    const data = await listAdminOrders(query, rawStatus ? rawStatus as OrderStatus : undefined);
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return adminJsonError(error); }
}
