import Link from "next/link";
import { redirect } from "next/navigation";
import { GalleryIcon, type GalleryIconName } from "@/components/GalleryIcon";
import { AccountPanel } from "@/components/identity/AccountPanel";
import { CustomRequestHistory } from "@/components/identity/CustomRequestHistory";
import { MarketingPreferences } from "@/components/identity/MarketingPreferences";
import { OrderHistory } from "@/components/identity/OrderHistory";
import { ReturnHistory } from "@/components/identity/ReturnHistory";
import { SignOutButton } from "@/components/identity/SignOutButton";
import { ProductCard } from "@/components/storefront/ProductCard";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/security/authorization";
import { getPublicProducts } from "@/modules/catalog/storefront";
import { getAccount, getCurrentActor, listAddresses } from "@/modules/identity/service";

export const metadata = { title: "My account" };

const sections = [
  { id: "overview", label: "Overview", href: "/account", icon: "home" },
  { id: "orders", label: "Orders & returns", href: "/account?section=orders", icon: "delivery" },
  { id: "commissions", label: "Custom artwork", href: "/account?section=commissions", icon: "brush" },
  { id: "profile", label: "Profile", href: "/account?section=profile", icon: "account" },
] as const satisfies readonly { id: string; label: string; href: string; icon: GalleryIconName }[];

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const { section } = await searchParams;
  const selected = sections.find(item => item.id === section) ?? sections[0];
  const actor = await getCurrentActor();
  if (!actor) redirect(`/auth/login?next=${encodeURIComponent(selected.href)}`);
  if (actor.role !== "CUSTOMER") redirect("/admin");

  return <div className="mx-auto min-h-[65vh] max-w-7xl px-5 pt-4 pb-16 sm:px-8 lg:px-12">
    <header className="mb-6 flex items-end justify-between gap-4 border-b border-border pb-5">
      <div><p className="gallery-kicker">Collector account</p><h1 className="mt-2 font-serif text-4xl font-semibold">My account</h1></div>
      <SignOutButton/>
    </header>
    <div className="grid items-start gap-6 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Account sections" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-2 sm:grid-cols-4 lg:grid-cols-1">
        {sections.map(item => <Link key={item.id} href={item.href} aria-current={item.id === selected.id ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-gallery-copy hover:bg-mat aria-[current=page]:bg-mat aria-[current=page]:text-charcoal">
          <GalleryIcon name={item.icon} className="size-4 shrink-0"/>{item.label}
        </Link>)}
      </nav>
      <div className="min-w-0">
        {selected.id === "overview" && <Overview userId={actor.userId}/>}
        {selected.id === "orders" && <Orders userId={actor.userId}/>}
        {selected.id === "commissions" && <Commissions userId={actor.userId}/>}
        {selected.id === "profile" && <Profile actor={actor}/>}
      </div>
    </div>
  </div>;
}

async function Overview({ userId }: { userId: string }) {
  const [account, latestOrder, products] = await Promise.all([
    getAccount(),
    prisma.order.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { orderNumber: true, status: true } }),
    getPublicProducts({}, 4),
  ]);
  return <>
    <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
      <h2 className="font-serif text-3xl font-semibold wrap-break-word">Welcome back, {account.name.split(" ")[0]}.</h2>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3 text-sm">
        {latestOrder ? <p>Latest order: <Link className="gallery-link" href={`/account/orders/${encodeURIComponent(latestOrder.orderNumber)}`}>{latestOrder.orderNumber}</Link> · {latestOrder.status.replaceAll("_", " ").toLowerCase()}</p>
          : <p className="text-gallery-copy">Discover new pieces or pick up where you left off.</p>}
        <Link className="gallery-link" href="/cart">View cart</Link>
      </div>
      {!account.emailVerifiedAt && <p className="mt-3 border-t border-border pt-3 text-sm text-gallery-copy"><Link className="gallery-link" href="/account?section=profile#verification">Verify your email</Link> before checking out.</p>}
    </section>
    <section className="mt-7" aria-labelledby="latest-artwork">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3"><h2 id="latest-artwork" className="font-serif text-3xl font-semibold">Latest artwork</h2><Link href="/shop" className="gallery-link text-sm">Shop all artwork</Link></div>
      {products.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4">{products.map(product => <ProductCard key={product.id} product={product}/>)}</div>
        : <p className="rounded-lg border border-border bg-surface p-5 text-gallery-copy">The studio is preparing its next collection. In the meantime, you can <Link href="/custom-artwork" className="gallery-link">request a custom piece</Link>.</p>}
    </section>
  </>;
}

async function Profile({ actor }: { actor: Actor }) {
  const [account, addresses] = await Promise.all([getAccount(), listAddresses(actor)]);
  const subscription = await prisma.newsletterSubscription.findUnique({ where: { email: account.email }, select: { unsubscribedAt: true } });
  return <div className="max-w-3xl space-y-4">
    <AccountPanel account={{ name: account.name, email: account.email, phone: account.phone, verified: Boolean(account.emailVerifiedAt) }} addresses={addresses}/>
    <MarketingPreferences initialSubscribed={Boolean(subscription && !subscription.unsubscribedAt)}/>
  </div>;
}

async function Orders({ userId }: { userId: string }) {
  const [orders, returns] = await Promise.all([
    prisma.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20, include: { items: { select: { productNameSnapshot: true, quantity: true } }, shipments: { select: { courierName: true, trackingNumber: true, trackingUrl: true, status: true } } } }),
    prisma.returnRequest.findMany({ where: { userId }, orderBy: { submittedAt: "desc" }, include: { order: { select: { orderNumber: true } } } }),
  ]);
  return <>
    <OrderHistory orders={orders.map(order => ({ ...order, totalAmount: order.totalAmount.toFixed(2), createdAt: order.createdAt.toISOString() }))}/>
    <ReturnHistory requests={returns.map(request => ({ ...request, refundAmount: request.refundAmount?.toFixed(2) ?? null, submittedAt: request.submittedAt.toISOString() }))}/>
  </>;
}

async function Commissions({ userId }: { userId: string }) {
  const requests = await prisma.customRequest.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { quotations: { orderBy: { createdAt: "desc" }, include: { order: { select: { id: true, orderNumber: true } } } } } });
  return <>
    <CustomRequestHistory requests={requests.map(request => ({
      id: request.id, artworkType: request.artworkType, description: request.description, status: request.status, createdAt: request.createdAt.toISOString(),
      quotations: request.quotations.map(quote => ({
        id: quote.id, amount: quote.amount.toFixed(2), deliveryAmount: quote.deliveryAmount.toFixed(2), currency: quote.currency, description: quote.description, preparationDays: quote.preparationDays,
        deliveryTerms: quote.deliveryTerms, specialConditions: quote.specialConditions, expiresAt: quote.expiresAt.toISOString(), status: quote.status, orderId: quote.order?.id ?? null, orderNumber: quote.order?.orderNumber ?? null,
      })),
    }))}/>
    <Link href="/custom-artwork" className="gallery-link mt-5 inline-block text-sm">Request custom artwork</Link>
  </>;
}
