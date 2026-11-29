import { AcceptAdminInvite } from "@/components/identity/AcceptAdminInvite";

export const metadata = { title: "Studio team invitation", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default function AdminInvitePage() {
  return <AcceptAdminInvite/>;
}
