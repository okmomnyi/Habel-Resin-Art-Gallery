import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <div className="w-full"><AuthCard mode="reset" token={token}/><p className="mt-5 text-center text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/login">Back to sign in</Link></p></div>;
}
