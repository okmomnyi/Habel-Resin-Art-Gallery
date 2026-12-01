import Link from "next/link";
import { studioHistory } from "@/modules/admin/history";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { readPage } from "@/modules/catalog/filters";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  await requireAdminPageActor();
  const params = await searchParams, stock = params.view === "stock";
  const { rows, page, pages } = await studioHistory(stock, readPage(params.page));
  const href = (n: number) => `/admin/history?view=${stock ? "stock" : "audit"}&page=${n}`;
  return <section><h1 className="font-serif text-4xl">Activity history</h1>
    <nav aria-label="History type" className="my-5 flex gap-4"><Link className="gallery-link" aria-current={!stock ? "page" : undefined} href="/admin/history">Audit log</Link>
      <Link className="gallery-link" aria-current={stock ? "page" : undefined} href="/admin/history?view=stock">Stock movements</Link></nav>
    <ul className="divide-y divide-border border-y border-border">{rows.map(r => <li key={r.id} className="grid gap-1 py-3 text-sm">
      <strong>{r.action.replaceAll("_", " ")}</strong><span className="break-words">{r.detail}</span>
      <span className="text-muted">{r.date.toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT · {r.actor}</span></li>)}</ul>
    {!rows.length && <p className="my-3">No activity recorded.</p>}
    {pages > 1 && <nav aria-label="History pages" className="mt-4 flex gap-4">{page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      <span>Page {page} of {pages}</span>{page < pages && <Link href={href(page + 1)}>Next</Link>}</nav>}</section>;
}
