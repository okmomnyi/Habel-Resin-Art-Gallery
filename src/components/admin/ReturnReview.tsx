import { AdminJsonForm } from "@/components/admin/AdminJsonForm";

export function ReturnReview({ returnId, status }: { returnId: string; status: string }) {
  const statuses = status === "SUBMITTED" ? ["UNDER_REVIEW", "NEEDS_INFORMATION", "APPROVED", "REJECTED"] : status === "UNDER_REVIEW" || status === "NEEDS_INFORMATION" ? ["UNDER_REVIEW", "NEEDS_INFORMATION", "APPROVED", "REJECTED"] : status === "APPROVED" ? ["REPLACEMENT_ARRANGED", "REFUND_RECORDED", "RESOLVED"] : status === "REPLACEMENT_ARRANGED" || status === "REJECTED" ? ["RESOLVED"] : [];
  if (!statuses.length) return <p className="text-xs text-muted">This return case is closed.</p>;
  return <div><AdminJsonForm endpoint={`/api/admin/returns/${returnId}`} method="PATCH" submitLabel="Save decision" className="grid gap-3 md:grid-cols-2" fields={[
    { name: "status", label: "Next status", type: "select", required: true, options: statuses.map((value) => ({ value, label: value.replaceAll("_", " ") })) },
    { name: "decision", label: "Decision or customer update", type: "textarea" },
    { name: "refundAmount", label: "Manual refund amount (KES)" },
    { name: "resolution", label: "Resolution shown to customer", type: "textarea" },
    { name: "refundReference", label: "M-Pesa refund transaction reference (refunds only)" },
    { name: "refundSentConfirmed", label: "I confirm this refund was sent outside the platform", type: "checkbox" },
  ]}/><p className="mt-3 text-xs leading-5 text-muted">“Refund recorded” stores a manual reference only. No payment provider refund is executed or marked successful by this workflow.</p></div>;
}
