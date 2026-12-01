import Link from "next/link";
import { listAdminOrders } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { OrderStatus } from "@/generated/prisma";
import { z } from "zod";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireAdminPageActor();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const status = z.enum(OrderStatus).safeParse(params.status).data;
  const orders = await listAdminOrders(query, status);
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Fulfilment</p><h1 className="mt-2 font-serif text-4xl">Orders</h1><p className="mt-2 text-sm text-muted">Payment status is confirmed only by provider callbacks. Use the order record to manage fulfilment and manual shipping.</p>
    <form method="get" className="mt-5 flex flex-wrap items-end gap-3 text-sm"><label>Order number or customer name<input name="q" maxLength={100} defaultValue={query} className="mt-1 block border border-border bg-surface p-2"/></label>
      <label>Status<select name="status" defaultValue={status ?? ""} className="mt-1 block border border-border bg-surface p-2"><option value="">All statuses</option>
        {Object.values(OrderStatus).map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></label><button className="gallery-button">Search orders</button><Link className="gallery-link" href="/admin/orders">Clear</Link></form>
    <div className="mt-8 overflow-x-auto border border-border bg-surface"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border text-[10px] uppercase tracking-wider text-muted"><tr><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Placed</th><th className="p-3">Payment</th><th className="p-3">Status</th><th className="p-3">Total</th></tr></thead><tbody className="divide-y divide-border">{orders.map((order) => <tr key={order.id}><td className="p-3"><Link className="underline underline-offset-4" href={`/admin/orders/${order.id}`}>{order.orderNumber}</Link></td><td className="p-3">{order.user.name}<span className="block text-xs text-muted">{order.user.email}</span></td><td className="p-3">{order.createdAt.toLocaleDateString("en-KE")}</td><td className="p-3">{order.paymentStatus}</td><td className="p-3">{order.status.replaceAll("_", " ")}</td><td className="p-3">KSh {order.totalAmount.toFixed(2)}</td></tr>)}{orders.length === 0 && <tr><td colSpan={6} className="p-4 text-muted">No orders yet.</td></tr>}</tbody></table></div>
  </div>;
}
