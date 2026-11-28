import Link from "next/link";
import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";

export default function ContactPage() {
  return <EditorialPage eyebrow="We’d love to hear from you" title="Contact the studio" intro="For questions about an artwork, delivery, or a custom idea, our studio will be happy to help.">
    <EditorialSection title="Studio contact details"><p>Contact details have not yet been provided by the business owner. Please add the approved support email, phone/WhatsApp number, studio hours, and social links before launch.</p><p>For now, browse the <Link href="/shop" className="underline underline-offset-4">published artwork</Link> or read about <Link href="/custom-artwork" className="underline underline-offset-4">custom artwork requests</Link>.</p></EditorialSection>
    <EditorialSection title="Visit us"><p>Studio location and exhibition schedule will be published here when confirmed. Visits should be arranged in advance.</p></EditorialSection>
  </EditorialPage>;
}
