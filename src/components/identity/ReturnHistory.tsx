import { PhotoLinks } from "@/components/CustomerPhotos";

type ReturnRow = { id: string; trackingNumber: string; attachments: { id: string }[]; reason: string; description: string; status: string; submittedAt: string; order: { orderNumber: string }; administratorDecision: string | null; resolution: string | null; refundAmount: string | null };
export function ReturnHistory({ requests }: { requests: ReturnRow[] }) {
  return <section className="mt-10 border-t border-border pt-8">
    <h2 className="font-serif text-3xl">Returns and delivery issues</h2>
    {!requests.length ? <p className="mt-3 text-sm text-muted">No delivery issues have been reported.</p> : <div className="mt-4 space-y-3">{requests.map(request =>
      <article key={request.id} className="border border-border bg-surface p-4">
        <div className="flex flex-wrap justify-between gap-2"><p className="font-medium">{request.trackingNumber} · {request.order.orderNumber} · {request.reason.replaceAll("_", " ")}</p><span className="text-xs uppercase tracking-wider text-sage">{request.status.replaceAll("_", " ")}</span></div>
        <p className="mt-2 text-sm leading-6">{request.description}</p><PhotoLinks kind="return" files={request.attachments}/>
        <p className="mt-1 text-xs text-muted">Submitted {new Date(request.submittedAt).toLocaleDateString("en-KE")}</p>
        {request.administratorDecision && <p className="mt-3 text-sm">Studio response: {request.administratorDecision}</p>}
        {request.resolution && <p className="mt-2 text-xs text-muted">Resolution: {request.resolution}</p>}
        {request.status === "REFUND_RECORDED" && request.refundAmount && <p className="mt-2 text-sm">Refund recorded: KSh {request.refundAmount}</p>}
      </article>)}</div>}
  </section>;
}
