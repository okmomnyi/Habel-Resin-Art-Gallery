import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import { PrivacyRequestForm } from "@/components/storefront/PrivacyRequestForm";
import { CookiePreferences } from "@/components/CookiePreferences";
import Link from "next/link";

export default function PrivacyPage() {
  return <EditorialPage eyebrow="Your information" title="Privacy" intro="We use the information needed to operate the store, fulfil orders, respond to requests, and honour the choices you make.">
    <EditorialSection title="Information and use"><p>Account details and delivery information support checkout and fulfilment. Custom request and return photos are resized, stripped of original metadata and encrypted in storage. The buyer and authorised studio staff can view them.</p><p>We email request updates and payment receipts, and keep an encrypted copy of each receipt. These service messages are separate from optional marketing emails. Payment providers handle payment credentials; the store must not retain raw card details.</p></EditorialSection>
    <div id="cookies" className="scroll-mt-24"><EditorialSection title="Cookie settings"><CookiePreferences settings/></EditorialSection></div>
    <EditorialSection title="Reviews and studio notes"><p>Reviewing a purchase is optional. If the studio approves your review, the product page shows the rating and any comment, not your name, email or order number. Do not put personal details in the comment.</p><p>Studio notes require a verified account and a separate opt-in. You can withdraw in <Link className="gallery-link" href="/account?section=profile">Profile</Link> or through the unsubscribe link in your email, without signing in.</p></EditorialSection>
    <EditorialSection title="Who handles your information"><p>Safaricom processes M-Pesa payments. Brevo delivers studio emails, and Cloudflare R2 stores artwork images and encrypted customer documents. Staff-only order notes are not part of the customer order timeline.</p></EditorialSection>
    <EditorialSection title="Your choices"><p>Use this form to request access, correction, deletion or a copy of your information, or to object to processing. The studio may need to verify your identity before acting. For questions about how long a particular record is kept, <Link className="gallery-link" href="/contact">contact the studio</Link>. Do not include an M-Pesa PIN or password.</p><PrivacyRequestForm /></EditorialSection>
  </EditorialPage>;
}
