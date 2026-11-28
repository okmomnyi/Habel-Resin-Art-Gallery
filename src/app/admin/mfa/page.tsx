import { redirect } from "next/navigation";
import { getCurrentAdminSession } from "@/modules/identity/service";
import { AdminMfaPanel } from "@/components/identity/AdminMfaPanel";

export const metadata = { title: "Administrator verification", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminMfaPage() {
  const session = await getCurrentAdminSession();
  if (!session) redirect("/auth/login?next=%2Fadmin%2Fmfa");
  return <main className="flex min-h-screen items-center justify-center bg-ivory px-5 py-10"><AdminMfaPanel/></main>;
}
