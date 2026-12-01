"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function ReviewForm({ orderId, productId, name }: { orderId: string; productId: string; name: string }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/reviews", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, productId, rating: Number(data.get("rating")), comment: data.get("comment") }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Could not save your review.");
      setMessage(result.message); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save your review."); }
    finally { setBusy(false); }
  }
  return <form className="mt-4 grid gap-2 text-sm" onSubmit={submit}><h3 className="font-semibold">{name}</h3>
    <label>Rating <select className="border border-border bg-surface p-2" name="rating" defaultValue="" required><option disabled value="">Choose rating</option>
      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} out of 5</option>)}</select></label>
    <label>Comment (optional)<textarea className="block w-full border border-border bg-surface p-2" name="comment" maxLength={1500}/></label>
    <button className="gallery-button justify-self-start" disabled={busy}>{busy ? "Submitting…" : "Submit review"}</button><p role="status">{message}</p></form>;
}
