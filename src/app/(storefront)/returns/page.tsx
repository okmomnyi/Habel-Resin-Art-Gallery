import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";

export default function ReturnsPage() {
  return <EditorialPage eyebrow="Here to help" title="Returns & damage" intro="If something is not right with your order, tell us so the studio can review it and work toward a fair resolution.">
    <EditorialSection title="Report a concern"><p>Customers will be able to submit a return or damage request with a description and photographs from their account. The reporting period and final terms are being confirmed and will be displayed before checkout.</p></EditorialSection>
    <EditorialSection title="What happens next"><p>The studio will review the details and may request more information. Depending on the circumstances, a resolution may include a replacement or a recorded refund. A blanket no-refunds policy does not apply.</p></EditorialSection>
    <p className="border-l-2 border-[#b49a70] pl-4 text-xs">Draft policy: confirm the damage reporting window and final customer-protection terms before launch.</p>
  </EditorialPage>;
}
