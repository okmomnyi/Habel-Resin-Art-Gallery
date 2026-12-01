import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";
import { socialReturnPath } from "@/modules/identity/social-return";
import { socialConfig } from "@/modules/identity/social-config";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = socialReturnPath((await searchParams).next);
  const socialHref = socialConfig() ? `/auth/social?next=${encodeURIComponent(next)}` : undefined;
  return <div className="w-full"><AuthCard mode="login" socialHref={socialHref}/><div className="mt-5 flex justify-between text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/forgot-password">Forgot password?</Link><Link className="underline underline-offset-4" href="/auth/register">Create account</Link></div></div>;
}
