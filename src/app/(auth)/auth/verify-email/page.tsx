import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <div className="w-full"><AuthCard mode="verify"/><p role="status" className="mt-4 text-center text-sm text-muted">{status === "invalid" ? "That link has expired or was already used. Request a new verification email after signing in." : "A verification link is sent after registration when email delivery is configured."}</p><p className="mt-5 text-center text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/login">Sign in</Link></p></div>;
}
