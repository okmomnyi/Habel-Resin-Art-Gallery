import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentActor } from "@/modules/identity/service";

export default async function AccountOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const actor = await getCurrentActor();
  if (!actor || actor.role !== "CUSTOMER") redirect("/auth/login?next=%2Faccount");
  const { orderNumber } = await params;
  const order = await prisma.order.findFirst({ where: { orderNumber, userId: actor.userId }, include: { items: true, shipments: { orderBy: { createdAt: "desc" } }, statusHistory: { orderBy: { createdAt: "desc" } } } });
  if (!order) notFound();
  return <main className="min-h-screen bg-ivory px-5 py-10 sm:px-8 sm:py-16"><article className="mx-auto max-w-4xl">
    <Link href="/account" className="text-xs underline underline-offset-4">Back to account</Link>
    <p className="mt-8 text-[10px] uppercase tracking-[0.2em] text-sage">Order detail</p><h1 className="mt-2 font-serif text-5xl">{order.orderNumber}</h1>
    <p className="mt-3 text-sm text-muted">Placed {order.createdAt.toLocaleDateString("en-KE", { dateStyle: "long" })} · {order.status.replaceAll("_", " ")} · payment {order.paymentStatus.toLowerCase()}</p>
    <section className="mt-8 border border-border bg-surface p-6"><h2 className="font-serif text-2xl">Artwork</h2><div className="mt-4 divide-y divide-border">{order.items.map((item) => <div key={item.id} className="flex justify-between gap-5 py-4 text-sm"><div><p>{item.productNameSnapshot}</p><p className="mt-1 text-xs text-muted">SKU {item.skuSnapshot} · quantity {item.quantity}</p></div><p className="whitespace-nowrap">KES {item.totalAmount.toFixed(2)}</p></div>)}</div><dl className="mt-2 space-y-2 border-t border-border pt-4 text-sm"><div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>KES {order.subtotal.toFixed(2)}</dd></div><div className="flex justify-between"><dt className="text-muted">Discount</dt><dd>KES {order.discountAmount.toFixed(2)}</dd></div><div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd>KES {order.shippingAmount.toFixed(2)}</dd></div>{order.taxRegistrationStatusSnapshot && <div className="flex justify-between"><dt className="text-muted">VAT ({order.taxRateSnapshot.toFixed(2)}%{order.taxInclusive ? ", included" : ""})</dt><dd>KES {order.taxAmount.toFixed(2)}</dd></div>}<div className="flex justify-between border-t border-border pt-3 font-medium"><dt>Total</dt><dd>KES {order.totalAmount.toFixed(2)}</dd></div></dl></section>
    <section className="mt-6 border border-border bg-surface p-6"><h2 className="font-serif text-2xl">Delivery</h2><p className="mt-3 text-sm">{String((order.addressSnapshot as { recipientName?: string }).recipientName ?? "")} · {String((order.addressSnapshot as { town?: string }).town ?? "")}, {String((order.addressSnapshot as { county?: string }).county ?? "")}</p>{order.shipments.map((shipment) => <div key={shipment.id} className="mt-4 border-t border-border pt-4 text-sm"><p>{shipment.courierName} · {shipment.status.replaceAll("_", " ")}</p>{shipment.trackingUrl && <a className="mt-2 inline-block underline underline-offset-4" href={shipment.trackingUrl} target="_blank" rel="noreferrer">Track delivery</a>}{shipment.trackingNumber && <p className="mt-2 text-xs text-muted">Tracking number: {shipment.trackingNumber}</p>}</div>)}</section>
    <section className="mt-6 border border-border bg-surface p-6"><h2 className="font-serif text-2xl">Order updates</h2><ol className="mt-4 space-y-3">{order.statusHistory.map((event) => <li key={event.id} className="flex justify-between gap-5 text-xs"><span>{event.newStatus.replaceAll("_", " ")}{event.note && <span className="block mt-1 text-muted">{event.note}</span>}</span><time className="whitespace-nowrap text-muted">{event.createdAt.toLocaleDateString("en-KE", { dateStyle: "medium" })}</time></li>)}</ol></section>
  </article></main>;
}
