import Link from "next/link";
import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import { ContactForm } from "@/components/storefront/ContactForm";

export default function ContactPage() {
  return <EditorialPage eyebrow="We’d love to hear from you" title="Contact the studio" intro="For questions about an artwork, delivery, or a custom idea, our studio will be happy to help.">
    <EditorialSection title="Send a message"><ContactForm/></EditorialSection>
    <EditorialSection title="Planning a commission?"><p>For a piece made especially for you, <Link href="/custom-artwork" className="gallery-link">start a custom artwork request</Link>.</p></EditorialSection>
  </EditorialPage>;
}
