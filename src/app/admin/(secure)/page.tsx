import Link from "next/link";
import { dashboardOverview } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";

function money(value: string) { return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(value)); }
export default async function AdminOverviewPage() {
  await requireAdminPageActor();
  const data = await dashboardOverview();
  const cards = [["Sales today", money(data.revenue.today)], ["Sales this month", money(data.revenue.month)], ["All recorded sales", money(data.revenue.allTime)], ["Orders awaiting action", String(data.counts.pendingOrders + data.counts.awaitingDispatch)], ["Custom requests", String(data.counts.customRequests)], ["Low stock",   String(data.counts.lowStock)]];
  return <div>
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Studio overview</p><h1 className="mt-2 font-serif text-4xl">Good day</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">A clear view of paid online orders, recorded in-person sales, and work that needs attention.</p>
    <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value]) => <section key={label} className="border border-border bg-surface p-5"><p className="text-[10px] uppercase tracking-[0.15em] text-muted">{label}</p><p className="mt-3 font-serif text-3xl">{value}</p></section>)}</div>
    <p className="mt-4 text-xs text-muted">{data.revenue.definition}</p>
    <div className="mt-10 grid gap-8 xl:grid-cols-[1.3fr_1fr]">
      <section><h2 className="font-serif text-2xl">Recent activity</h2><div className="mt-3 divide-y divide-border border-y border-border bg-surface">{data.recent.map((row) => <div key={`${row.kind}-${row.id}`} className="grid grid-cols-[1fr_auto] gap-3 p-4 text-sm"><div><p className="font-medium">{row.ref} <span className="ml-2 text-[10px] uppercase tracking-wider text-sage">{row.kind === "ORDER" ? "Website" : "External"}</span></p><p className="mt-1 text-xs text-muted">{row.label} · {row.date.toLocaleDateString("en-KE")} · {row.status}</p></div><p className="self-center">{money(row.amount)}</p></div>)}{data.recent.length === 0 && <p className="p-4 text-sm text-muted">No sales recorded yet.</p>}</div></section>
      <section><div className="flex items-center justify-between"><h2 className="font-serif text-2xl">Stock to review</h2><Link href="/admin/products" className="text-xs underline underline-offset-4">Manage products</Link></div><div className="mt-3 divide-y divide-border border-y border-border bg-surface">{data.lowStock.map((row) => <div key={`${row.sku}-${row.name}`} className="flex items-center justify-between gap-3 p-4"><div><p className="text-sm">{row.name}</p><p className="mt-1 text-xs text-muted">{row.sku}</p></div><p className="text-xs text-muted">{row.available} available</p></div>)}{data.lowStock.length === 0 && <p className="p-4 text-sm text-muted">No items are below their stock thresholds.</p>}</div></section>
    </div>
  </div>;
}
