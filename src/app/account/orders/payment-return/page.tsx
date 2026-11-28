import Link from "next/link";
import { PaymentStatus } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { getCurrentActor } from "@/modules/identity/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment status" };

export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ orderId?: string }> }) {
  const { orderId = "" } = await searchParams;
  const actor = await getCurrentActor();
  const order = actor?.role === "CUSTOMER" && /^[0-9a-f-]{36}$/i.test(orderId)
    ? await prisma.order.findFirst({ where: { id: orderId, userId: actor.userId }, select: { paymentStatus: true, orderNumber: true } })
    : null;
  const isPending = order?.paymentStatus === PaymentStatus.PENDING || order?.paymentStatus === PaymentStatus.PROCESSING;
  const state = !order ? "unavailable" : order.paymentStatus === PaymentStatus.SUCCEEDED ? "paid" : isPending ? "pending" : "failed";
  const orderNumber = order?.orderNumber ?? "";
  return <main className="mx-auto max-w-2xl px-6 py-20"><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Payment status</p><h1 className="mt-3 font-serif text-4xl">{state === "paid" ? "Payment confirmed" : state === "pending" ? "M-Pesa payment is processing" : state === "failed" ? "Payment was not completed" : "Payment status unavailable"}</h1><p className="mt-4 text-sm leading-6 text-muted">{state === "paid" ? `Order ${orderNumber} is confirmed.` : state === "pending" ? `Order ${orderNumber} will update after Safaricom confirms your M-Pesa payment. If you have not approved the prompt, check your phone.` : state === "failed" ? "The payment was not confirmed. You can review your order and contact the studio if you need help." : "We could not match this status check to an order in your account. Check your order history or contact the studio."}</p><div className="mt-7 flex gap-5"><Link href="/account" className="inline-flex border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">View my account</Link>{order && <Link href={`/account/orders/${encodeURIComponent(order.orderNumber)}`} className="inline-flex border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">View order</Link>}</div></main>;
}
