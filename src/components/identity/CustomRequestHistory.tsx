"use client";

import { PhotoLinks } from "@/components/CustomerPhotos";
import { useState } from "react";
import { useRouter } from "next/navigation";

type RequestRow = {
  id: string; trackingNumber: string; rejectionReason: string | null; attachments: { id: string }[]; artworkType: string; description: string; status: string; createdAt: string;
  quotations: { id: string; amount: string; deliveryAmount: string; currency: string; description: string; preparationDays: number; deliveryTerms: string; specialConditions: string | null; expiresAt: string; status: string; orderId: string | null; orderNumber: string | null }[];
};

export function CustomRequestHistory({ requests }: { requests: RequestRow[] }) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  async function answer(id: string, decision: "ACCEPT" | "DECLINE") {
    try {
      const response = await fetch(`/api/quotations/${id}/respond`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message ?? "Could not update quotation.");
      setStatuses(current => ({ ...current, [id]: decision === "ACCEPT" ? `Quotation accepted. Order ${result.data.orderNumber} was created.` : "Quotation declined." }));
      router.refresh();
    } catch (error) {
      setStatuses(current => ({ ...current, [id]: error instanceof Error ? error.message : "Could not confirm your decision. Check your account before trying again." }));
    }
  }
  if (!requests.length) return <section><h2 className="font-serif text-3xl font-semibold">Custom artwork</h2><p className="mt-3 text-sm text-muted">Your custom artwork requests and quotations will appear here.</p></section>;
  return <section><h2 className="font-serif text-3xl font-semibold">Custom artwork</h2><div className="mt-4 space-y-4">{requests.map((request) => <article id={request.trackingNumber} key={request.id} className="border border-border bg-surface p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="gallery-label text-gallery-bronze">{request.trackingNumber}</p><h3 className="font-serif text-2xl">{request.artworkType}</h3></div><span className="text-xs uppercase tracking-wider text-sage">{request.status.replaceAll("_", " ")}</span></div><p className="mt-2 text-sm leading-6">{request.description}</p><PhotoLinks kind="commission" files={request.attachments}/>{request.rejectionReason && <p className="mt-3 text-sm"><strong>Reason from the studio:</strong> {request.rejectionReason}</p>}<p className="mt-2 text-xs text-muted">Submitted {new Date(request.createdAt).toLocaleDateString("en-KE")}</p>{request.quotations.map((quote) => <div key={quote.id} className="mt-5 border-t border-border pt-4"><p className="text-[10px] uppercase tracking-wider text-sage">Quotation · {quote.status}</p><p className="mt-2 font-serif text-2xl">KSh {quote.amount} artwork + KSh {quote.deliveryAmount} delivery</p><p className="mt-2 text-sm leading-6">{quote.description}</p><p className="mt-2 text-xs text-muted">Preparation: {quote.preparationDays} days · {quote.deliveryTerms}</p>{quote.specialConditions && <p className="mt-2 text-xs">{quote.specialConditions}</p>}<p className="mt-2 text-xs text-muted">Expires {new Date(quote.expiresAt).toLocaleString("en-KE")}</p>{quote.orderId && <a href={`/account/orders/${quote.orderNumber}`} className="mt-3 inline-block text-xs underline underline-offset-4">View order {quote.orderNumber}</a>}{quote.status === "SENT" && new Date(quote.expiresAt) > new Date() && <div className="mt-4 flex gap-3"><button onClick={() => answer(quote.id, "ACCEPT")} className="bg-charcoal px-4 py-2 text-xs uppercase tracking-wider text-on-action">Accept and create order</button><button onClick={() => answer(quote.id, "DECLINE")} className="border border-border px-4 py-2 text-xs uppercase tracking-wider">Decline</button></div>}<p role="status" className="mt-2 text-xs text-muted">{statuses[quote.id]}</p></div>)}</article>)}</div></section>;
}
