import { NotificationPanel } from "@/components/notifications/NotificationPanel";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { readPage } from "@/modules/catalog/filters";

export const metadata = { title: "Notifications · Studio" };

export default async function StudioNotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await requireAdminPageActor();
  return <NotificationPanel scope="staff" requested={readPage((await searchParams).page)}/>;
}
