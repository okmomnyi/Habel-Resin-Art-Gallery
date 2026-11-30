import { PhotoLinks } from "@/components/CustomerPhotos";
import { listAdminCustomRequests } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { CustomRequestReview } from "@/components/admin/CustomRequestReview";

export default async function AdminCustomRequestsPage({ searchParams }: { searchParams: Promise<{ tracking?: string }> }) {
  await requireAdminPageActor();
  const { tracking } = await searchParams;
  const reference = typeof tracking === "string" ? tracking.trim().toUpperCase().slice(0, 40) : "";
  const requests = await listAdminCustomRequests(reference || undefined);
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Bespoke work</p><h1 className="mt-2 font-serif text-4xl">Custom artwork requests</h1><p className="mt-2 text-sm text-muted">Review the idea, set expectations, and send a time-limited quotation.</p>
    <form method="get" className="mt-5 flex flex-wrap items-end gap-3"><label className="text-sm">Tracking number<input name="tracking" defaultValue={reference} maxLength={40} className="mt-1 block h-11 border border-border bg-surface px-3"/></label><button className="gallery-button">Find request</button></form>
    <div className="mt-8 space-y-5">{requests.map((request) => <article key={request.id} className="border border-border bg-surface p-5 md:p-7"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-sage">{request.trackingNumber} · {request.status.replaceAll("_", " ")}</p><h2 className="mt-2 font-serif text-2xl">{request.artworkType}</h2><p className="mt-1 text-xs text-muted">{request.user.name} · {request.user.email} · {request.createdAt.toLocaleDateString("en-KE")}</p></div><p className="text-xs text-muted">{request.deliveryLocation}</p></div>
      <div className="mt-5 grid gap-5 border-t border-border pt-5 md:grid-cols-2"><div><p className="text-[10px] uppercase tracking-wider text-muted">Description</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{request.description}</p><dl className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-muted">Dimensions</dt><dd>{request.preferredDimensions ?? "Not specified"}</dd></div><div><dt className="text-muted">Colours</dt><dd>{request.preferredColours ?? "Not specified"}</dd></div><div><dt className="text-muted">Budget</dt><dd>{request.budgetMin ? `KSh ${request.budgetMin.toFixed(2)}` : "—"}{request.budgetMax ? ` to KSh ${request.budgetMax.toFixed(2)}` : ""}</dd></div><div><dt className="text-muted">Notes</dt><dd>{request.additionalNotes ?? "—"}</dd></div></dl></div><div><p className="text-[10px] uppercase tracking-wider text-muted">Private reference files</p><PhotoLinks kind="commission" files={request.attachments}/>{request.rejectionReason && <p className="mt-3 text-sm">Reason given to customer: {request.rejectionReason}</p>}</div></div>
      <CustomRequestReview status={request.status} requestId={request.id} quotations={request.quotations.map((q) => ({ id: q.id, amount: q.amount.toFixed(2), deliveryAmount: q.deliveryAmount.toFixed(2), status: q.status, expiresAt: q.expiresAt.toISOString() }))}/>
    </article>)}{requests.length === 0 && <p className="border border-border bg-surface p-5 text-sm text-muted">{reference ? "No matching request." : "No custom requests have been submitted."}</p>}</div>
  </div>;
}
