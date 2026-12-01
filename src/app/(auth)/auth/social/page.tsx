import { ClerkSocialSignIn } from "@/components/identity/ClerkSocialSignIn";
import { socialConfig } from "@/modules/identity/social-config";
import { socialReturnPath } from "@/modules/identity/social-return";

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = socialReturnPath((await searchParams).next);
  const config = socialConfig();
  return <section><h1 className="font-serif text-3xl font-semibold">Sign in with Google or Apple</h1>
    <p className="my-4 text-sm text-muted">Choose your provider. If you already shop with us, you can link your existing account and keep your orders.</p>
    {config ? <ClerkSocialSignIn publishableKey={config.publishableKey} next={next}/> : <p role="status">Social sign-in is not available in this environment.</p>}
    <a href={`/auth/login?next=${encodeURIComponent(next)}`} className="gallery-link mt-5 inline-block">Use shop email and password instead</a>
  </section>;
}
