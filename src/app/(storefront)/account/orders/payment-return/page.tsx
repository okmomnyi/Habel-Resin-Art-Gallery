import Link from "next/link";
import { PaymentStatus } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { getCurrentActor } from "@/modules/identity/service";
import { releaseDueReservations } from "@/modules/orders/expiration";
import { PaymentStatusRefresh } from "@/components/storefront/PaymentStatusRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment status" };

export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ orderId?: string }> }) {
  const { orderId = "" } = await searchParams;
  const actor = await getCurrentActor();
  const owned = actor?.role === "CUSTOMER" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(orderId) ? { id: orderId, userId: actor.userId } : null;
  if (owned) await releaseDueReservations(owned);
  const order = owned ? await prisma.order.findFirst({ where: owned, select: { status: true, paymentStatus: true, orderNumber: true, payments: { where: { reconciliationIssue: { not: null } }, select: { id: true }, take: 1 } } }) : null;
  const isPending = order?.paymentStatus === PaymentStatus.PENDING || order?.paymentStatus === PaymentStatus.PROCESSING;
  const state = !order ? "unavailable" : order.status === "REFUND_PENDING" ? "review" : order.paymentStatus === PaymentStatus.SUCCEEDED ? "paid" : order.payments.length ? "reconcile" : order.status === "CANCELLED" ? "cancelled" : isPending ? "pending" : "failed";
  const orderNumber = order?.orderNumber ?? "";
  return <section className="mx-auto max-w-2xl px-6 py-12">
    <p className="gallery-kicker">Payment status</p><h1 className="mt-3 font-serif text-4xl">{state === "reconcile" ? "Payment needs checking" : state === "review" ? "Refund review pending" : state === "cancelled" ? "Checkout closed" : state === "paid" ? "Payment confirmed" : state === "pending" ? "Awaiting payment confirmation" : state === "failed" ? "Payment was not completed" : "Payment status unavailable"}</h1>
    <p className="mt-4 text-sm leading-6 text-muted">{state === "reconcile" ? `The studio needs to check the payment for ${orderNumber}. Do not pay again. Contact the studio with this order number.` : state === "review" ? `Payment for ${orderNumber} is under refund review. Do not pay again. Contact the studio with your order number.` : state === "cancelled" ? `The reservation for ${orderNumber} was released. If money was deducted, contact the studio before placing another order.` : state === "paid" ? `Order ${orderNumber} is confirmed.` : state === "pending" ? `If you requested a prompt, check your phone. Order ${orderNumber} will update when the payment is verified or the ten-minute reservation ends.` : state === "failed" ? "The payment was not confirmed. You can review your order and contact the studio if you need help." : "We could not match this status check to an order in your account. Check your order history or contact the studio."}</p>
    {state === "pending" && <PaymentStatusRefresh/>}
    <div className="mt-7 flex gap-5"><Link href="/account?section=orders" className="gallery-link text-sm">View my orders</Link>{order && <Link href={`/account/orders/${encodeURIComponent(order.orderNumber)}`} className="gallery-link text-sm">View order</Link>}</div>
  </section>;
}
