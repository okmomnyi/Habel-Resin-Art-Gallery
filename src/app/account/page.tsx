import { redirect } from "next/navigation";
import { getCurrentActor, getAccount, listAddresses } from "@/modules/identity/service";
import { AccountPanel } from "@/components/identity/AccountPanel";
import { OrderHistory } from "@/components/identity/OrderHistory";
import { prisma } from "@/lib/db";
import { CustomRequestHistory } from "@/components/identity/CustomRequestHistory";
import { ReturnHistory } from "@/components/identity/ReturnHistory";
import { MarketingPreferences } from "@/components/identity/MarketingPreferences";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/auth/login?next=%2Faccount");
  if (actor.role !== "CUSTOMER") redirect("/admin");
  const account = await getAccount();
  const [addresses, orders, customRequests, returnRequests, newsletterSubscription] = await Promise.all([
    listAddresses(actor),
    prisma.order.findMany({ where: { userId: actor.userId }, orderBy: { createdAt: "desc" }, take: 20, include: { items: { select: { productNameSnapshot: true, quantity: true } }, shipments: { select: { courierName: true, trackingNumber: true, trackingUrl: true, status: true } } } }),
    actor.role === "CUSTOMER" ? prisma.customRequest.findMany({ where: { userId: actor.userId }, orderBy: { createdAt: "desc" }, include: { quotations: { orderBy: { createdAt: "desc" }, include: { order: { select: { id: true, orderNumber: true } } } } } }) : Promise.resolve([]),
    actor.role === "CUSTOMER" ? prisma.returnRequest.findMany({ where: { userId: actor.userId }, orderBy: { submittedAt: "desc" }, include: { order: { select: { orderNumber: true } } } }) : Promise.resolve([]),
    prisma.newsletterSubscription.findUnique({ where: { email: account.email }, select: { unsubscribedAt: true } }),
  ]);
  return <main className="min-h-screen bg-ivory px-5 py-10 sm:px-8 sm:py-16"><div className="mx-auto max-w-6xl"><AccountPanel account={{ ...account, emailVerifiedAt: account.emailVerifiedAt?.toISOString() ?? null }} initialAddresses={addresses}/><MarketingPreferences initialSubscribed={Boolean(newsletterSubscription && !newsletterSubscription.unsubscribedAt)}/><OrderHistory orders={orders.map((order) => ({ ...order, totalAmount: order.totalAmount.toFixed(2), createdAt: order.createdAt.toISOString() }))}/><CustomRequestHistory requests={customRequests.map((request) => ({ id: request.id, artworkType: request.artworkType, description: request.description, status: request.status, createdAt: request.createdAt.toISOString(), quotations: request.quotations.map((quote) => ({ id: quote.id, amount: quote.amount.toFixed(2), deliveryAmount: quote.deliveryAmount.toFixed(2), currency: quote.currency, description: quote.description, preparationDays: quote.preparationDays, deliveryTerms: quote.deliveryTerms, specialConditions: quote.specialConditions, expiresAt: quote.expiresAt.toISOString(), status: quote.status, orderId: quote.order?.id ?? null, orderNumber: quote.order?.orderNumber ?? null })) }))}/><ReturnHistory requests={returnRequests.map((request) => ({ ...request, refundAmount: request.refundAmount?.toFixed(2) ?? null, submittedAt: request.submittedAt.toISOString() }))}/></div></main>;
}
