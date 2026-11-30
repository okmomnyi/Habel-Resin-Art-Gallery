import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import { PrivacyRequestForm } from "@/components/storefront/PrivacyRequestForm";
import { CookiePreferences } from "@/components/CookiePreferences";

export default function PrivacyPage() {
  return <EditorialPage eyebrow="Your information" title="Privacy" intro="We use the information needed to operate the store, fulfil orders, respond to requests, and honour the choices you make.">
    <EditorialSection title="Information and use"><p>Account details and delivery information support checkout and fulfilment. Custom request and return photos are resized, stripped of original metadata and encrypted in storage. The buyer and authorised studio staff can view them.</p><p>We email request updates and payment receipts, and keep an encrypted copy of each receipt. These service messages are separate from optional marketing emails. Payment providers handle payment credentials; the store must not retain raw card details.</p></EditorialSection>
    <div id="cookies" className="scroll-mt-24"><EditorialSection title="Cookie settings"><CookiePreferences settings/></EditorialSection></div>
    <EditorialSection title="Your choices"><p>You may submit a data access, correction, deletion, portability or objection request below. A privacy contact and retention details will be published once confirmed by the business.</p><PrivacyRequestForm /></EditorialSection>
    <p className="max-w-[70ch] border-l-2 border-gold pl-4 text-sm leading-6 text-gallery-secondary">Draft notice: this page is not a substitute for an approved privacy policy. Confirm controllers, processors, retention, privacy contact and ODPC obligations before launch.</p>
  </EditorialPage>;
}
