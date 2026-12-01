import Link from "next/link";
import { GalleryIcon } from "@/components/GalleryIcon";
import { inboxPage, type InboxScope } from "@/modules/notifications/inbox";
import { InboxAction } from "./InboxAction";

const titles = { CONFIRMED: "Order confirmed", PROCESSING: "Order in preparation", READY_FOR_DISPATCH: "Order ready for dispatch",
  DISPATCHED: "Order dispatched", DELIVERED: "Order delivered", CANCELLED: "Order cancelled", REFUND_PENDING: "Payment under refund review",
  REFUNDED: "Order refunded", PENDING_PAYMENT: "Payment pending", quote: "Your artwork quotation is ready",
  commission: "New commission request", return: "New return request", offer: "Studio offer" };
const date = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" });

export async function NotificationPanel({ scope, requested }: { scope: InboxScope; requested: number }) {
  const { rows, offers, unread, page, pages } = await inboxPage(scope, requested);
  const staff = scope === "staff", Heading = staff ? "h1" : "h2";
  const href = (n: number) => staff ? `/admin/notifications?page=${n}` : `/account?section=notifications&page=${n}`;
  const keys = rows.filter(r => r.unread).map(r => r.key);
  return <section aria-label={staff ? "Studio notifications" : "Account notifications"} className="max-w-4xl">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="gallery-kicker">{staff ? "Studio desk" : "Your account"}</p>
      <Heading className="mt-2 font-serif text-3xl font-semibold">Notifications</Heading>
      <p className="mt-2 text-sm text-muted">{staff ? "Paid orders, refund reviews and new studio requests." : "Order updates, artwork quotations and offers you can save."}</p></div>
      <span className="rounded-full border border-border px-3 py-1 text-sm">{unread} unread</span></div>
    {keys.length > 0 && <div className="mt-4"><InboxAction label="Mark this page as read" endpoint="/api/notifications" body={{ scope, keys }}/></div>}
    {!rows.length ? <div className="mt-6 rounded-lg border border-border bg-surface p-6"><GalleryIcon name="bell"/><p className="mt-2 font-semibold">No notifications yet.</p></div> :
      <ul className="mt-5 grid gap-3">{rows.map(row => {
        const offer = row.kind === "offer" ? offers.find(c => c.id === row.target) : undefined;
        const saved = !!offer?.claims.length;
        const link = row.kind === "commission" ? `/admin/custom-requests?tracking=${encodeURIComponent(row.ref)}`
          : row.kind === "return" ? `/admin/returns?tracking=${encodeURIComponent(row.ref)}`
          : row.kind === "quote" ? `/account?section=commissions&tracking=${encodeURIComponent(row.ref)}`
          : staff ? `/admin/orders/${row.target}` : `/account/orders/${encodeURIComponent(row.ref)}`;
        return <li key={row.key} className={`rounded-lg border bg-surface p-4 sm:p-5 ${row.unread ? "border-sage" : "border-border"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><span>{offer ? "Offer" : row.ref}{row.unread && <strong className="ml-2 text-charcoal">Unread</strong>}</span>
            <time dateTime={row.at.toISOString()}>{date.format(row.at)} EAT</time></div>
          <h3 className="mt-2 font-semibold">{offer ? `${offer.discountType === "PERCENTAGE" ? `${offer.discountValue}%` : `KSh ${offer.discountValue}`} off` : titles[row.kind]}</h3>
          {offer && <p className="mt-1 text-sm leading-6 text-muted">{offer._count.products || offer._count.categories ? "Selected artwork." : "Store-wide offer."}
            {offer.minimumOrderValue && ` Minimum order KSh ${offer.minimumOrderValue}.`}{offer.maximumDiscount && ` Maximum discount KSh ${offer.maximumDiscount}.`}
            {offer.expiresAt && ` Ends ${date.format(offer.expiresAt)} EAT.`} {saved ? `Saved coupon: ${offer.code}.` : "Save it to your account. Availability is checked at checkout."}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">{offer ? saved ? <Link className="gallery-link" href={`/checkout?offer=${offer.id}`}>Use at checkout</Link> :
            <InboxAction endpoint={`/api/account/offers/${offer.id}/claim`} label="Claim offer"/> :
            <Link className="gallery-link" href={link}>{row.kind === "quote" ? "Review quotation" : row.kind === "commission" || row.kind === "return" ? "View request" : "View order"}</Link>}
            {row.unread && <InboxAction endpoint="/api/notifications" body={{ scope, keys: [row.key] }} label="Mark as read"/>}</div>
        </li>;
      })}</ul>}
    {pages > 1 && <nav aria-label="Notification pages" className="mt-6 flex items-center gap-4 text-sm">
      {page > 1 && <Link className="gallery-link" href={href(page - 1)}>Newer</Link>}<span>Page {page} of {pages}</span>
      {page < pages && <Link className="gallery-link" href={href(page + 1)}>Older</Link>}</nav>}
  </section>;
}
