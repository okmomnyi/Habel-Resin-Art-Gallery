import { AdminJsonForm } from "@/components/admin/AdminJsonForm";

export function PrivacyRequestReview({ requestId, status }: { requestId: string; status: string }) {
  if (status === "COMPLETED" || status === "REJECTED") return <p className="text-xs text-muted">This request is closed.</p>;
  return <div>
    <AdminJsonForm endpoint={`/api/admin/privacy-requests/${requestId}`} method="PATCH" submitLabel="Save review" className="grid gap-3 md:grid-cols-2" fields={[
      { name: "status", label: "Status", type: "select", required: true, options: [{ value: "IN_PROGRESS", label: "In progress" }, { value: "COMPLETED", label: "Completed" }, { value: "REJECTED", label: "Rejected" }] },
      { name: "resolution", label: "Action taken or reason", type: "textarea", required: true },
    ]}/>
    <p className="mt-3 text-xs leading-5 text-muted">Verify the requester’s identity through your approved channel before disclosing, correcting, or deleting personal data. Record the identity check and action in the resolution.</p>
  </div>;
}
