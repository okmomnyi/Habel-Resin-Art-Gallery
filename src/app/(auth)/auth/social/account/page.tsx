import Link from "next/link";
import { SocialAccountForm } from "@/components/identity/SocialAccountForm";
import { socialConfig } from "@/modules/identity/social-config";
import { socialAccountChoice } from "@/modules/identity/social-account";
import { socialReturnPath } from "@/modules/identity/social-return";
import { IdentityError } from "@/modules/identity/service";

export default async function SocialAccountPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = socialReturnPath((await searchParams).next);
  let choice, message;
  try {
    if (!socialConfig()) throw new IdentityError("SOCIAL_UNAVAILABLE", "Social sign-in is currently unavailable.", 503);
    choice = await socialAccountChoice();
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    message = error.message;
  }
  return <section className="border border-border bg-surface p-6"><h1 className="font-serif text-3xl font-semibold">Your shop account</h1>
    {choice ? <SocialAccountForm {...choice} next={next}/> : <p role="alert" className="mt-4">{message}</p>}
    <Link href={`/auth/login?next=${encodeURIComponent(next)}`} className="gallery-link mt-5 inline-block">Back to sign-in</Link></section>;
}
