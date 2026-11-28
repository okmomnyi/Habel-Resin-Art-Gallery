import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";

export default function TermsPage() {
  return <EditorialPage eyebrow="Before you order" title="Terms of sale" intro="The final terms for purchasing original and made-to-order artwork are being prepared for owner and legal review.">
    <EditorialSection title="Orders and payment"><p>Order details, delivery charges, applicable tax, and payment method will be presented before an order is placed. An order is not marked paid based only on a browser redirect.</p></EditorialSection>
    <EditorialSection title="Made-to-order work"><p>Custom artwork terms, preparation time, quotation expiry, cancellation and refund conditions must be clearly stated in the quotation before acceptance.</p></EditorialSection>
    <p className="border-l-2 border-[#b49a70] pl-4 text-xs">Draft terms: replace this notice with approved terms, governing details and consumer information before enabling production checkout.</p>
  </EditorialPage>;
}
