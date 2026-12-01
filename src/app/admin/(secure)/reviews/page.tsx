import { AdminActionButton } from "@/components/admin/AdminJsonForm";
import { pendingReviews } from "@/modules/catalog/reviews";
import { requireAdminPageActor } from "@/modules/admin/auth";

export default async function ReviewsPage() {
  await requireAdminPageActor();
  const reviews = await pendingReviews();
  return <section><h1 className="font-serif text-4xl">Review moderation</h1>
    <p className="mt-3 text-sm text-muted">Oldest submissions first. Publish honest feedback, including negative ratings. Decline spam, abuse or comments that reveal personal details.</p>
    {!reviews.length && <p className="mt-6">No reviews awaiting moderation.</p>}
    {reviews.map(r => <article key={r.id} className="mt-4 border border-border bg-surface p-5"><h2 className="font-semibold">{r.product.name} · {r.rating}/5</h2>
      {r.comment && <p className="my-3 whitespace-pre-wrap break-words">{r.comment}</p>}
      <div className="mt-3 flex gap-3">{[true, false].map(approved => <AdminActionButton key={String(approved)} endpoint={`/api/admin/reviews/${r.id}`} body={{ approved }} label={approved ? "Publish" : "Decline"}/>)}</div>
    </article>)}</section>;
}
