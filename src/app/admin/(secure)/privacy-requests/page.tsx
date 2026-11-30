import { PrivacyRequestReview } from "@/components/admin/PrivacyRequestReview";
import { listAdminPrivacyRequests } from "@/modules/admin/customer-service";
import { requireAdminPageActor } from "@/modules/admin/auth";

export const metadata = { title: "Privacy requests · Studio administration" };

export default async function AdminPrivacyRequestsPage() {
  await requireAdminPageActor();
  const requests = await listAdminPrivacyRequests();
  return <div>
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Customer care</p><h1 className="mt-2 font-serif text-4xl">Privacy requests</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Track access, correction, deletion, portability and other privacy requests. Verify the requester before acting on the data.</p>
    <div className="mt-8 space-y-5">{requests.map((request) => <article key={request.id} className="border border-border bg-surface p-5 md:p-7"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-sage">{request.status.replaceAll("_", " ")} · {request.requestType.replaceAll("_", " ")}</p><h2 className="mt-2 font-serif text-2xl">{request.email}</h2><p className="mt-1 text-xs text-muted">Received {request.receivedAt.toLocaleString("en-KE")}{request.assignedTo ? ` · Assigned to ${request.assignedTo.name}` : " · Unassigned"}</p></div></div><p className="mt-5 whitespace-pre-wrap border-t border-border pt-4 text-sm leading-6">{request.description || "No additional details provided."}</p>{request.resolution && <p className="mt-3 text-xs text-muted">Resolution: {request.resolution}</p>}<div className="mt-5 border-t border-border pt-5"><PrivacyRequestReview requestId={request.id} status={request.status}/></div></article>)}{requests.length === 0 && <p className="border border-border bg-surface p-5 text-sm text-muted">No privacy requests have been submitted.</p>}</div>
  </div>;
}
