import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminOrder } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { OrderFulfilment } from "@/components/admin/OrderFulfilment";
import { AdminJsonForm } from "@/components/admin/AdminJsonForm";

type Props = { params: Promise<{ orderId: string }> };
export default async function AdminOrderDetailPage({ params }: Props) {
  await requireAdminPageActor();
  const { orderId } = await params; const order = await getAdminOrder(orderId); if (!order) notFound();
  const shipment = order.shipments[0];
  const address = order.addressSnapshot as { recipientName?: string; phone?: string; county?: string; town?: string; area?: string | null; street?: string | null; building?: string | null };
  return <div><Link href="/admin/orders" className="text-xs text-muted underline underline-offset-4">← Orders</Link><p className="mt-6 text-[10px] uppercase tracking-[0.2em] text-sage">Order record</p><h1 className="mt-2 font-serif text-4xl">{order.orderNumber}</h1><p className="mt-2 text-xs text-muted">Placed {order.createdAt.toLocaleString("en-KE")} · {order.status.replaceAll("_", " ")} · payment {order.paymentStatus}</p>
    {order.quotation && <Link className="gallery-link mt-3 block text-sm" href={`/admin/custom-requests?tracking=${order.quotation.customRequest.trackingNumber}`}>Custom request: {order.quotation.customRequest.trackingNumber}</Link>}
    {order.quotation && <a className="gallery-link mt-3 block text-sm" href={`/api/account/orders/${order.id}/invoice`}>Download custom artwork invoice (PDF)</a>}
    {order.notifications.length > 0 && <a className="gallery-link mt-3 inline-block text-sm" href={`/api/account/orders/${order.id}/receipt`}>Download archived payment receipt</a>}
    {order.payments.flatMap(payment => payment.refunds.map(refund =>
      <section key={refund.id} className="mt-4 max-w-xl border border-border bg-surface p-4 text-sm">
        <h2 className="font-semibold">Refund · KSh {refund.amount.toFixed(2)}</h2>
        {refund.status === "PENDING" && refund.idempotencyKey === `late-payment:${payment.id}` ? <>
          <p className="my-3">The payment arrived after checkout closed. Check the merchant statement, refund the full amount in M-Pesa, then record that transfer here. This form does not send money.</p>
          <AdminJsonForm endpoint={`/api/admin/orders/${order.id}/refunds/${refund.id}`} fields={[
            { name: "refundReference", label: "M-Pesa refund transaction reference", required: true },
            { name: "refundSentConfirmed", label: "I verified that the full refund was sent", type: "checkbox", required: true },
          ]} submitLabel="Record completed refund"/>
        </> : <p className="mt-2">{refund.status.replaceAll("_", " ")}{refund.providerReference && ` · ${refund.providerReference}`}{refund.processedAt && ` · ${refund.processedAt.toLocaleDateString("en-KE")}`}</p>}
      </section>))}
    {order.payments.filter(p => p.provider === "MPESA" && (p.callbackReceivedAt || p.reconciliationIssue || p.providerReference && !p.providerEventReference)).map(p =>
      <section key={p.id} className="mt-4 border border-border bg-surface p-4 text-sm">
        <h2 className="font-semibold">M-Pesa reconciliation</h2>
        <p>Checkout: {p.providerReference ?? "No acknowledgement recorded"} · Expected: {p.currency} {p.amount.toFixed(2)}</p>
        <p>{p.callbackReceivedAt ? `Callback received ${p.callbackReceivedAt.toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT · result ${p.callbackResultCode} · reported amount ${p.callbackAmount?.toFixed(2) ?? "not supplied"}` : "No callback recorded. Do not treat the order as paid."}</p>
        {p.mpesaReceiptNumber && <p>Reported M-Pesa receipt: {p.mpesaReceiptNumber}</p>}
        {p.reconciliationIssue ? <p className="font-semibold">Manual review: {p.reconciliationIssue.replaceAll("_", " ")}. Check the merchant statement before taking action.</p>
          : p.providerEventReference ? <p>Provider result verified and recorded.</p> : p.callbackReceivedAt && <p>Waiting for Daraja status verification.</p>}
      </section>)}
    <div className="mt-8 grid gap-8 xl:grid-cols-[1fr_340px]"><div className="space-y-7"><section className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Artwork</h2><div className="mt-4 divide-y divide-border">{order.items.map((item) => <div key={item.id} className="flex justify-between gap-3 py-3 text-sm"><div><p>{item.quantity} × {item.productNameSnapshot}</p><p className="mt-1 text-xs text-muted">SKU {item.skuSnapshot}</p></div><p>KSh {item.totalAmount.toFixed(2)}</p></div>)}</div><div className="mt-4 border-t border-border pt-4 text-right text-sm">Subtotal KSh {order.subtotal.toFixed(2)}<p className="mt-1">Delivery KSh {order.shippingAmount.toFixed(2)}</p><p className="mt-2 font-medium">Total KSh {order.totalAmount.toFixed(2)}</p></div></section>
        <OrderFulfilment orderId={order.id} status={order.status} paymentStatus={order.paymentStatus} shipmentId={shipment?.id}/>
        <section><h2 className="font-serif text-2xl">Status history</h2><div className="mt-3 divide-y divide-border border-y border-border bg-surface">{order.statusHistory.map((item) => <div key={item.id} className="p-3 text-xs"><p>{item.oldStatus?.replaceAll("_", " ") ?? "Created"} → {item.newStatus.replaceAll("_", " ")}</p><p className="mt-1 text-muted">{item.createdAt.toLocaleString("en-KE")} · {item.note ?? ""}</p></div>)}</div></section>
      </div><aside className="space-y-5"><section className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Customer</h2><p className="mt-3 text-sm">{order.user.name}</p><p className="mt-1 text-xs text-muted">{order.user.email}</p><p className="mt-1 text-xs text-muted">{order.user.phone ?? "No phone recorded"}</p></section><section className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Delivery</h2><p className="mt-3 text-sm">{address.recipientName}<br/>{address.area ? `${address.area}, ` : ""}{address.town}, {address.county}<br/>{[address.building, address.street].filter(Boolean).join(", ")}<br/>{address.phone}</p>{shipment && <div className="mt-4 border-t border-border pt-4 text-xs"><p>{shipment.courierName} · {shipment.status.replaceAll("_", " ")}</p><p className="mt-1">{shipment.trackingNumber ?? "No tracking number"}</p>{shipment.trackingUrl && <a href={shipment.trackingUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block underline underline-offset-4">Open tracking</a>}</div>}</section><section className="border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Payments</h2>{order.payments.map((payment) => <div key={payment.id} className="mt-3 text-xs"><p>{payment.provider} · {payment.paymentMethod} · {payment.status}</p><p className="mt-1 text-muted">KSh {payment.amount.toFixed(2)} · ref {payment.providerReference ?? "pending"}</p></div>)}</section></aside></div>
  </div>;
}
