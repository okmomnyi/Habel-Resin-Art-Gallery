import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentActor } from "@/modules/identity/service";
import { requireAdmin } from "@/lib/security/authorization";
import { isStudioOwner } from "@/modules/identity/admin-invitation-policy";

const links = [["Overview", "/admin"], ["Products", "/admin/products"], ["Collections", "/admin/categories"], ["Promotions", "/admin/promotions"], ["Orders", "/admin/orders"], ["Delivery", "/admin/shipping"], ["Customers", "/admin/customers"], ["Privacy requests", "/admin/privacy-requests"], ["External sales", "/admin/external-sales"], ["Custom artwork", "/admin/custom-requests"], ["Returns", "/admin/returns"]] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await getCurrentActor();
  try { requireAdmin(actor); } catch { redirect(actor?.role === "ADMIN" ? "/admin/mfa" : "/auth/login?next=%2Fadmin"); }
  return <div className="min-h-screen bg-ivory text-charcoal md:grid md:grid-cols-[230px_1fr]">
    <aside className="border-b border-border bg-surface p-5 md:min-h-screen md:border-b-0 md:border-r md:p-7">
      <Link href="/admin" className="font-serif text-2xl">Habel <span className="font-body text-[10px] uppercase tracking-[0.16em] text-muted">Studio</span></Link>
      <nav aria-label="Administration" className="mt-7 flex gap-2 overflow-x-auto md:flex-col">{[...links, ...(!process.env.ADMIN_OWNER_USER_ID || isStudioOwner(actor) ? [["Team", "/admin/team"]] : [])].map(([label, href]) => <Link key={href} href={href} className="whitespace-nowrap border border-transparent px-3 py-2 text-xs text-muted hover:border-border hover:text-charcoal">{label}</Link>)}</nav>
      <Link href="/" className="mt-7 hidden text-xs text-muted underline underline-offset-4 md:block">View storefront</Link>
    </aside>
    <main className="min-w-0 p-5 md:p-10">{children}</main>
  </div>;
}
