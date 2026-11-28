import Link from "next/link";
import { ReturnRequestForm } from "@/components/identity/ReturnRequestForm";

export type AccountOrder = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalAmount: string;
  currency: string;
  createdAt: string;
  items: { productNameSnapshot: string; quantity: number }[];
  shipments: { courierName: string; trackingNumber: string | null; trackingUrl: string | null; status: string }[];
};

export function OrderHistory({ orders }: { orders: AccountOrder[] }) {
  return <section className="mt-12 border-t border-border pt-10">
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Your purchases</p>
    <h2 className="mt-3 font-serif text-3xl">Order history</h2>
    {!orders.length ? <p className="mt-4 text-sm text-muted">Your orders will appear here after checkout.</p> : <div className="mt-6 space-y-3">{orders.map((order) => {
      const shipment = order.shipments.find((item) => item.trackingUrl || item.trackingNumber);
      return <article key={order.orderNumber} className="grid gap-3 border border-border bg-surface p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div><Link href={`/account/orders/${order.orderNumber}`} className="font-medium underline underline-offset-4">{order.orderNumber}</Link><p className="mt-1 text-xs text-muted">{new Date(order.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })} · {order.items.map((item) => `${item.productNameSnapshot} × ${item.quantity}`).join(", ")}</p><p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-sage">{order.status.replaceAll("_", " ")} · payment {order.paymentStatus.toLowerCase()}</p></div>
        <div className="text-sm sm:text-right"><p>{order.currency} {Number(order.totalAmount).toLocaleString("en-KE", { minimumFractionDigits: 2 })}</p>{shipment?.trackingUrl ? <a href={shipment.trackingUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs underline underline-offset-4">Track delivery</a> : shipment?.trackingNumber && <p className="mt-2 text-xs text-muted">Tracking: {shipment.trackingNumber}</p>}{order.status === "DELIVERED" && <ReturnRequestForm orderId={order.id}/>}</div>
      </article>;
    })}</div>}
  </section>;
}
