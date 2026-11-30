import { listAdminCustomers } from "@/modules/admin/customer-service";
import { requireAdminPageActor } from "@/modules/admin/auth";

export const metadata = { title: "Customers · Studio administration" };

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdminPageActor();
  const { q = "" } = await searchParams;
  const customers = await listAdminCustomers(q);
  return <div>
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Customer relationships</p>
    <h1 className="mt-2 font-serif text-4xl">Customers</h1>
    <form className="mt-6 flex max-w-xl gap-2"><label className="sr-only" htmlFor="customer-query">Search customers</label><input id="customer-query" name="q" defaultValue={q} placeholder="Name, email or phone" className="h-11 min-w-0 flex-1 border border-border bg-surface px-3 text-sm"/><button className="bg-charcoal px-5 text-xs uppercase tracking-wider text-on-action">Search</button></form>
    <div className="mt-6 overflow-x-auto border border-border bg-surface"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border bg-ivory text-[10px] uppercase tracking-wider text-muted"><tr>{["Customer", "Orders", "Email", "Marketing consent", "Joined"].map((label) => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-border">{customers.map((customer) => <tr key={customer.id}><td className="px-4 py-4"><p className="font-medium">{customer.name}</p><p className="mt-1 text-xs text-muted">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p></td><td className="px-4 py-4">{customer.orderCount}</td><td className="px-4 py-4 text-xs">{customer.emailVerified ? "Verified" : "Unverified"}</td><td className="px-4 py-4 text-xs">{customer.marketingConsent ? "Opted in" : "Not opted in"}</td><td className="px-4 py-4 text-xs text-muted">{customer.joinedAt.toLocaleDateString("en-KE")}</td></tr>)}</tbody></table>{customers.length === 0 && <p className="p-5 text-sm text-muted">No customers match that search.</p>}</div>
    <p className="mt-3 text-xs text-muted">Customer records are read-only here. Marketing consent reflects the latest recorded preference.</p>
  </div>;
}
