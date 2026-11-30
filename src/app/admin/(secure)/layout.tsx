import { NavigationLink } from "@/components/NavigationLink";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { isStudioOwner } from "@/modules/identity/admin-invitation-policy";

const links = [["Overview", "/admin"], ["Products", "/admin/products"], ["Collections", "/admin/categories"], ["Promotions", "/admin/promotions"], ["Orders", "/admin/orders"], ["Delivery", "/admin/shipping"], ["Customers", "/admin/customers"], ["Privacy requests", "/admin/privacy-requests"], ["External sales", "/admin/external-sales"], ["Custom artwork", "/admin/custom-requests"], ["Returns", "/admin/returns"]] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await requireAdminPageActor();
  return <div className="min-h-screen bg-ivory text-charcoal md:grid md:grid-cols-[230px_1fr]">
    <aside className="border-b border-border bg-surface p-5 md:min-h-screen md:border-b-0 md:border-r md:p-7">
      <NavigationLink href="/admin" className="inline-flex items-baseline gap-1 font-serif text-2xl pointer-coarse:min-h-11">Habel Accessories <span className="font-body text-[10px] uppercase tracking-[0.16em] text-muted">Studio</span></NavigationLink>
      <nav aria-label="Administration" className="mt-7 flex gap-2 overflow-x-auto md:flex-col">{[...links, ...(!process.env.ADMIN_OWNER_USER_ID || isStudioOwner(actor) ? [["Team", "/admin/team"]] : [])].map(([label, href]) => <NavigationLink key={href} href={href} className="inline-flex shrink-0 items-center whitespace-nowrap border border-transparent px-3 py-2 text-xs text-muted hover:border-border hover:text-charcoal pointer-coarse:min-h-11">{label}</NavigationLink>)}</nav>
      <NavigationLink href="/" className="mt-7 hidden text-xs text-muted underline underline-offset-4 md:block">View storefront</NavigationLink>
    </aside>
    <main className="min-w-0 p-5 md:p-10">{children}</main>
  </div>;
}
