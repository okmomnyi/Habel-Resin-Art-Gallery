"use client";

import { AdminActionButton, AdminJsonForm } from "@/components/admin/AdminJsonForm";

export function CustomRequestReview(props: { requestId: string; status: string; quotations: { id: string; amount: string; deliveryAmount: string; status: string; expiresAt: string }[] }) {
  const open = ["SUBMITTED", "UNDER_REVIEW", "NEEDS_INFORMATION", "QUOTED"].includes(props.status);
  return <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
    {open && <><div className="space-y-2"><p className="text-[10px] uppercase tracking-wider text-muted">Update request</p><AdminActionButton endpoint={`/api/admin/custom-requests/${props.requestId}`} label="Mark under review" body={{ status: "UNDER_REVIEW" }}/><AdminActionButton endpoint={`/api/admin/custom-requests/${props.requestId}`} label="Need more information" body={{ status: "NEEDS_INFORMATION" }}/>
      <details className="pt-3"><summary className="cursor-pointer font-semibold">Reject request</summary>
        <p className="my-2 text-sm text-muted">The customer will see this reason in their account and email. Open quotations will close.</p>
        <AdminJsonForm endpoint={`/api/admin/custom-requests/${props.requestId}`} method="PATCH" fixedValues={{ status: "DECLINED" }} submitLabel="Reject and notify customer" fields={[{ name: "note", label: "Reason for the customer (5–500 characters)", type: "textarea", required: true }]}/>
      </details></div>
    <div><p className="mb-3 text-xs text-muted">Sending a new quotation withdraws the previous unaccepted offer. Only the current quotation can create an order.</p><AdminJsonForm endpoint={`/api/admin/custom-requests/${props.requestId}/quotations`} submitLabel="Send quotation" className="grid gap-3" fields={[
      { name: "description", label: "Scope of work", type: "textarea", required: true }, { name: "amount", label: "Artwork price (KES)", required: true }, { name: "deliveryAmount", label: "Delivery cost (KES)", required: true, defaultValue: 0 }, { name: "preparationDays", label: "Preparation days", type: "number", required: true }, { name: "deliveryTerms", label: "Delivery terms", type: "textarea", required: true }, { name: "specialConditions", label: "Special conditions", type: "textarea" }, { name: "expiresAt", label: "Expiry date and time", type: "datetime-local", required: true },
    ]}/></div></>}
    {props.quotations.length > 0 && <div className="lg:col-span-2"><p className="text-[10px] uppercase tracking-wider text-muted">Quotation history</p><div className="mt-2 flex flex-wrap gap-2">{props.quotations.map((q) => <span key={q.id} className="border border-border px-3 py-2 text-xs">KSh {q.amount} + delivery KSh {q.deliveryAmount} · {q.status} · expires {new Date(q.expiresAt).toLocaleDateString("en-KE")}</span>)}</div></div>}
  </div>;
}
