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
import { CatalogControls } from "@/components/storefront/CatalogControls";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/security/authorization";
import { getPublicCategories, getPublicProducts } from "@/modules/catalog/storefront";
import { catalogHref, readCatalogFilters, readPage, type CatalogFilters, type CatalogSearchParams } from "@/modules/catalog/filters";
import { getAccount, getCurrentActor, listAddresses } from "@/modules/identity/service";
import { releaseDueReservations } from "@/modules/orders/expiration";
import { NavigationLink } from "@/components/NavigationLink";
import { NotificationPanel } from "@/components/notifications/NotificationPanel";

export const metadata = { title: "My account" };

const sections = [
  { id: "overview", label: "Overview", href: "/account", icon: "home" },
  { id: "orders", label: "Orders & returns", href: "/account?section=orders", icon: "delivery" },
  { id: "notifications", label: "Notifications", href: "/account?section=notifications", icon: "bell" },
  { id: "commissions", label: "Custom artwork", href: "/account?section=commissions", icon: "brush" },
  { id: "profile", label: "Profile", href: "/account?section=profile", icon: "account" },
] as const satisfies readonly { id: string; label: string; href: string; icon: GalleryIconName }[];

export default async function AccountPage({ searchParams }: { searchParams: Promise<CatalogSearchParams & { section?: string | string[]; tracking?: string }> }) {
  const params = await searchParams;
  const selected = sections.find(item => item.id === params.section) ?? sections[0];
  const filters = readCatalogFilters(params);
  const tracking = typeof params.tracking === "string" ? params.tracking.trim().toUpperCase().slice(0, 40) : "";
  const actor = await getCurrentActor();
  if (!actor) redirect(`/auth/login?next=${encodeURIComponent(selected.id === "overview" ? catalogHref("/account", filters) : selected.href + (selected.id === "commissions" && tracking ? `&tracking=${encodeURIComponent(tracking)}` : ""))}`);
  if (actor.role !== "CUSTOMER") redirect("/admin");
  if (selected.id === "overview" || selected.id === "orders") await releaseDueReservations({ userId: actor.userId });

  return <div className="mx-auto min-h-[65vh] max-w-7xl px-5 pt-4 pb-16 sm:px-8 lg:px-12">
    <header className="mb-6 flex items-end justify-between gap-4 border-b border-border pb-5">
      <div><p className="gallery-kicker">Collector account</p><h1 className="mt-2 font-serif text-3xl font-semibold">My account</h1></div>
      <SignOutButton/>
    </header>
    <div className="grid items-start gap-6 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Account sections" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-2 sm:grid-cols-3 lg:grid-cols-1">
        {sections.map(item => <NavigationLink key={item.id} href={item.href} aria-current={item.id === selected.id ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 rounded-md px-3 text-[0.8125rem] font-semibold text-gallery-copy hover:bg-mat aria-[current=page]:bg-mat aria-[current=page]:text-charcoal">
          <GalleryIcon name={item.icon} className="size-3.5 shrink-0"/>{item.label}
        </NavigationLink>)}
      </nav>
      <div className="min-w-0">
        {selected.id === "overview" && <Overview userId={actor.userId} filters={filters}/>}
        {selected.id === "orders" && <Orders userId={actor.userId}/>}
        {selected.id === "notifications" && <NotificationPanel scope="customer" requested={readPage(params.page)}/>}
        {selected.id === "commissions" && <Commissions userId={actor.userId} tracking={tracking}/>}
        {selected.id === "profile" && <Profile actor={actor}/>}
      </div>
    </div>
  </div>;
}

async function Overview({ userId, filters }: { userId: string; filters: CatalogFilters }) {
  const shopHref = catalogHref("/shop", filters);
  const filtered = shopHref !== "/shop";
  const [account, latestOrder, products, categories] = await Promise.all([
    getAccount(),
    prisma.order.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { orderNumber: true, status: true } }),
    getPublicProducts(filters, filtered ? 48 : 12),
    getPublicCategories(),
  ]);
  return <>
    <section className="rounded-lg border border-border bg-surface p-4">
      <h2 className="font-serif text-2xl font-semibold wrap-break-word">Welcome back, {account.name.split(" ")[0]}.</h2>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3 text-sm">
        {latestOrder ? <p>Latest order: <Link className="gallery-link" href={`/account/orders/${encodeURIComponent(latestOrder.orderNumber)}`}>{latestOrder.orderNumber}</Link> · {latestOrder.status.replaceAll("_", " ").toLowerCase()}</p>
          : <p className="text-gallery-copy">Discover new pieces or pick up where you left off.</p>}
        <Link className="gallery-link" href="/cart">View cart</Link>
      </div>
      {!account.emailVerifiedAt && <p className="mt-3 border-t border-border pt-3 text-sm text-gallery-copy"><Link className="gallery-link" href="/account?section=profile#verification">Verify your email</Link> before checking out.</p>}
    </section>
    <section className="mt-5" aria-labelledby="latest-artwork">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3"><h2 id="latest-artwork" className="font-serif text-2xl font-semibold">{filtered ? "Artwork results" : "Latest artwork"}</h2><Link href={shopHref} className="gallery-link text-[0.8125rem]">{filtered ? "View results in shop" : "Shop all artwork"}</Link></div>
      <CatalogControls key={shopHref} action="/account" filters={filters} categories={categories}/>
      {products.length ? <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">{products.map(product => <ProductCard key={product.id} product={product} compact/>)}</div>
        : <p className="rounded-lg border border-border bg-surface p-4 text-sm text-gallery-copy">{filtered ? <>No pieces match these filters. <Link href="/account" className="gallery-link">Show all artwork</Link>.</> : <>The studio is preparing its next collection. In the meantime, you can <Link href="/custom-artwork" className="gallery-link">request a custom piece</Link>.</>}</p>}
    </section>
  </>;
}

async function Profile({ actor }: { actor: Actor }) {
  const [account, addresses] = await Promise.all([getAccount(), listAddresses(actor)]);
  const subscription = await prisma.newsletterSubscription.findUnique({   where: { email: account.email }, select: { unsubscribedAt: true, syncDueAt: true } });
  return <div className="max-w-3xl space-y-4">
    <AccountPanel account={{ name: account.name, email: account.email, phone: account.phone, verified: Boolean(account.emailVerifiedAt) }} addresses={addresses}/>
    <div id="studio-notes">{account.emailVerifiedAt ?     <MarketingPreferences initialSubscribed={Boolean(subscription && !subscription.unsubscribedAt)} initialPending={!!subscription?.syncDueAt}/> :
      <p className="text-sm text-muted">Verify your email address to manage studio notes.</p>}</div>
  </div>;
}

async function Orders({ userId }: { userId: string }) {
  const [orders, returns] = await Promise.all([
    prisma.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20, include: { items: { select: { productNameSnapshot: true, quantity: true } }, shipments: { select: { courierName: true, trackingNumber: true, trackingUrl: true, status: true } } } }),
    prisma.returnRequest.findMany({ where: { userId }, orderBy: { submittedAt: "desc" }, include: { attachments: { select: { id: true } }, order: { select: { orderNumber: true } } } }),
  ]);
  return <>
    <OrderHistory orders={orders.map(order => ({ ...order, totalAmount: order.totalAmount.toFixed(2), createdAt: order.createdAt.toISOString() }))}/>
    <ReturnHistory requests={returns.map(request => ({ ...request, refundAmount: request.refundAmount?.toFixed(2) ?? null, submittedAt: request.submittedAt.toISOString() }))}/>
  </>;
}

async function Commissions({ userId, tracking }: { userId: string; tracking: string }) {
  const requests = await prisma.customRequest.findMany({ where: { userId, ...(tracking ? { trackingNumber: tracking } : {}) }, orderBy: { createdAt: "desc" }, include: { attachments: { select: { id: true } }, quotations: { where: { status: { not: "DRAFT" } }, omit: { createdById: true }, orderBy: { createdAt: "desc" }, include: { order: { select: { id: true, orderNumber: true } } } } } });
  return <>
    <form method="get" className="mb-5 flex flex-wrap items-end gap-3"><input type="hidden" name="section" value="commissions"/>
      <label className="text-sm">Tracking number<input name="tracking" defaultValue={tracking} maxLength={40} placeholder="ART-…" className="mt-1 block h-11 border border-border bg-surface px-3"/></label><button className="gallery-button">Find request</button>
      {tracking && <Link href="/account?section=commissions" className="gallery-link text-sm">Show all</Link>}
    </form>
    {tracking && !requests.length ? <p>No matching custom request in your account.</p> : <CustomRequestHistory requests={requests.map(request => ({
      id: request.id, artworkType: request.artworkType, description: request.description, status: request.status, createdAt: request.createdAt.toISOString(),
      trackingNumber: request.trackingNumber, rejectionReason: request.rejectionReason, attachments: request.attachments,
      quotations: request.quotations.map(quote => ({
        id: quote.id, amount: quote.amount.toFixed(2), deliveryAmount: quote.deliveryAmount.toFixed(2), currency: quote.currency, description: quote.description, preparationDays: quote.preparationDays,
        deliveryTerms: quote.deliveryTerms, specialConditions: quote.specialConditions, expiresAt: quote.expiresAt.toISOString(), status: quote.status, orderId: quote.order?.id ?? null, orderNumber: quote.order?.orderNumber ?? null,
      })),
    }))}/>}
    <Link href="/custom-artwork" className="gallery-link mt-5 inline-block text-sm">Request custom artwork</Link>
  </>;
}
