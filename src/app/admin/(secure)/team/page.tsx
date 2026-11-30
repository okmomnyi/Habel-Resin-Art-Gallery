import { notFound } from "next/navigation";
import { TeamInvitations } from "@/components/admin/TeamInvitations";
import { prisma } from "@/lib/db";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { isStudioOwner } from "@/modules/identity/admin-invitation-policy";
import { listPendingAdminInvitations } from "@/modules/identity/admin-invitations";

export const metadata = { title: "Studio team", robots: { index: false, follow: false } };

export default async function TeamPage() {
  const actor = await requireAdminPageActor();
  if (!process.env.ADMIN_OWNER_USER_ID) return <section className="max-w-2xl">
    <h1 className="font-serif text-4xl">Studio team</h1>
    <p className="mt-4 leading-7">Invitations are disabled until the site operator identifies the studio owner. If this is the owner’s account, set <code>ADMIN_OWNER_USER_ID</code> in the server configuration to the account ID below, then restart or redeploy.</p>
    <p className="mt-4 text-sm">Your administrator account ID: <code className="select-all break-all">{actor.userId}</code></p>
  </section>;
  if (!isStudioOwner(actor)) notFound();

  const [admins, pending] = await Promise.all([
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, name: true, email: true, twoFactorEnabled: true }, orderBy: { name: "asc" } }),
    listPendingAdminInvitations(actor.userId),
  ]);
  return <section className="max-w-3xl">
    <p className="gallery-kicker">Administration</p><h1 className="mt-3 font-serif text-4xl">Studio team</h1>
    <p className="mt-3 text-sm leading-6 text-muted">Only the studio owner can invite administrators. An administrator can manage the shop after completing authenticator setup.</p>
    <TeamInvitations pending={pending.map(row => ({ id: row.id, email: row.email, expiresAt: row.expiresAt.toISOString() }))}/>
    <h2 className="mt-8 font-serif text-2xl">Administrators</h2>
    <ul className="mt-3 divide-y divide-border border-y border-border">{admins.map(admin => <li key={admin.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
      <div className="min-w-0"><strong>{admin.name}{admin.id === actor.userId ? " · Owner" : ""}</strong><p className="wrap-anywhere text-muted">{admin.email}</p></div>
      <span>{admin.twoFactorEnabled ? "Authenticator enabled" : "Awaiting authenticator setup"}</span>
    </li>)}</ul>
  </section>;
}
