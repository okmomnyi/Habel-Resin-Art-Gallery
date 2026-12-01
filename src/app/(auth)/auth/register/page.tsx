import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";
import { socialReturnPath } from "@/modules/identity/social-return";
import { socialConfig } from "@/modules/identity/social-config";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = socialReturnPath((await searchParams).next);
  const socialHref = socialConfig() ? `/auth/social?next=${encodeURIComponent(next)}` : undefined;
  return <div className="w-full"><AuthCard mode="register" socialHref={socialHref}/><p className="mt-5 text-center text-sm text-muted">Already have an account? <Link className="underline underline-offset-4" href="/auth/login">Sign in</Link></p></div>;
}
