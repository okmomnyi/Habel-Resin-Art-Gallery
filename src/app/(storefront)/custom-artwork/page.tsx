import Link from "next/link";
import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import { CustomRequestForm } from "@/components/storefront/CustomRequestForm";
import { getCurrentActor, getAccount } from "@/modules/identity/service";

export default async function CustomArtworkPage() {
  const actor = await getCurrentActor();
  const account = actor?.role === "CUSTOMER" ? await getAccount().catch(() => null) : null;
  return <EditorialPage eyebrow="Made in conversation" title="Custom artwork" intro="Tell us about the place, palette or feeling you want a piece to hold. We’ll talk through the idea and prepare a considered quotation.">
    <EditorialSection title="A thoughtful process"><p>Share your artwork type, preferred dimensions, colours, budget and delivery location. A studio administrator will review your request and send a quotation for you to accept or decline from your account.</p></EditorialSection>
    {actor?.role !== "CUSTOMER" ? <div className="border border-border bg-surface p-6"><p className="text-sm leading-6">Sign in to your customer account to make a custom artwork request.</p><Link href="/auth/login?next=%2Fcustom-artwork" className="mt-5 inline-block bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.13em] text-on-action">Sign in</Link></div> : !account?.emailVerifiedAt ? <div className="border border-border bg-surface p-6"><p className="text-sm leading-6">Please verify your email address before submitting a custom request.</p><Link href="/account?section=profile#verification" className="mt-5 inline-block border-b border-gold pb-1 text-xs">Verify email in Profile</Link></div> : <CustomRequestForm/>}
    <p className="text-xs leading-5 text-muted">Reference image uploads will become available after a private storage integration is configured. Please describe the visual direction in the form for now.</p>
  </EditorialPage>;
}
