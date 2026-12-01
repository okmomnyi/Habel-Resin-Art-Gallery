import { NavigationLink } from "@/components/NavigationLink";
import { AdminNavigation } from "@/components/admin/AdminNavigation";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { isStudioOwner } from "@/modules/identity/admin-invitation-policy";
import { InboxBell } from "@/components/notifications/InboxBell";

const links = [["Overview", "/admin"], ["Notifications", "/admin/notifications"], ["Products", "/admin/products"], ["Collections", "/admin/categories"], ["Promotions", "/admin/promotions"], ["Orders", "/admin/orders"], ["Delivery", "/admin/shipping"], ["Customers", "/admin/customers"], ["Privacy requests", "/admin/privacy-requests"], ["External sales", "/admin/external-sales"], ["Custom artwork", "/admin/custom-requests"], ["Returns", "/admin/returns"], ["Reviews", "/admin/reviews"], ["Activity history", "/admin/history"], ["Team", "/admin/team"]] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await requireAdminPageActor();
  return <div className="min-h-screen bg-ivory text-charcoal md:grid md:grid-cols-[230px_1fr]">
    <aside className="border-b border-border bg-surface p-5 md:min-h-screen md:border-b-0 md:border-r md:p-7">
      <div className="flex items-center justify-between gap-2"><NavigationLink href="/admin" className="min-w-0 font-serif text-2xl pointer-coarse:min-h-11">Habel Accessories <span className="font-body text-[10px] uppercase tracking-[0.16em] text-muted">Studio</span></NavigationLink><InboxBell staff/></div>
      <AdminNavigation links={links.filter(([, href]) => href !== "/admin/team" || !process.env.ADMIN_OWNER_USER_ID || isStudioOwner(actor))}/>
      <NavigationLink href="/" className="mt-7 hidden text-xs text-muted underline underline-offset-4 md:block">View storefront</NavigationLink>
    </aside>
    <main className="min-w-0 p-5 md:p-10">{children}</main>
  </div>;
}
