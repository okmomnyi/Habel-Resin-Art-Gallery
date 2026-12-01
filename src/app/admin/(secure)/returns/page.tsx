import { PhotoLinks } from "@/components/CustomerPhotos";
import { listAdminReturns } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { ReturnReview } from "@/components/admin/ReturnReview";
import Link from "next/link";

export default async function AdminReturnsPage({ searchParams }: { searchParams: Promise<{ tracking?: string }> }) {
  await requireAdminPageActor();
  const { tracking } = await searchParams;
  const reference = typeof tracking === "string" ? tracking.trim().slice(0, 40) : "";
  const returns = await listAdminReturns(reference || undefined);
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Customer care</p><h1 className="mt-2 font-serif text-4xl">Returns and delivery issues</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Review requests for damage, wrong or missing items, and description mismatches. Refund recording is manual until a provider refund adapter exists.</p>
    {reference && <Link className="gallery-link mt-3 inline-block" href="/admin/returns">View all returns</Link>}
    <div className="mt-8 space-y-5">{returns.map((request) => <article key={request.id} className="border border-border bg-surface p-5 md:p-7"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-sage">{request.trackingNumber} · {request.status.replaceAll("_", " ")}</p><h2 className="mt-2 font-serif text-2xl">{request.order.orderNumber} · {request.reason.replaceAll("_", " ")}</h2><p className="mt-1 text-xs text-muted">{request.user.name} · {request.user.email} · {request.submittedAt.toLocaleDateString("en-KE")}</p></div><p className="text-sm">{request.order.currency} {request.order.totalAmount.toFixed(2)}</p></div><p className="mt-5 whitespace-pre-wrap border-t border-border pt-4 text-sm leading-6">{request.description}</p><PhotoLinks kind="return" files={request.attachments}/>{request.administratorDecision && <p className="mt-3 text-sm">Previous decision: {request.administratorDecision}</p>}{request.resolution && <p className="mt-2 text-xs text-muted">Previous resolution: {request.resolution}</p>}<div className="mt-5 border-t border-border pt-5"><ReturnReview returnId={request.id} status={request.status}/></div></article>)}{!returns.length && <p className="border border-border bg-surface p-5 text-sm text-muted">No return requests have been submitted.</p>}</div>
  </div>;
}
