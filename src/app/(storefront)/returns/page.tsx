import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import Link from "next/link";

export default function ReturnsPage() {
  return <EditorialPage eyebrow="Here to help" title="Returns & damage" intro="If something is not right with your order, tell us so the studio can review it and work toward a fair resolution.">
    <EditorialSection title="Report an issue"><p>For an order marked delivered, open <Link className="gallery-link" href="/account?section=orders">Orders &amp; returns</Link>, choose the order and select “Report a delivery issue.” Tell us what was damaged, missing, incorrect or different from the description. Photos are optional.</p><p>Keep the return reference shown after submission. If the order is not marked delivered, or you cannot use the form, <Link className="gallery-link" href="/contact">contact the studio</Link> with your order number.</p></EditorialSection>
    <EditorialSection title="Review and decision"><p>Reporting an issue does not automatically approve a refund. The studio reviews the order and any evidence, may ask for more information, and records its decision in your account. Depending on the case, the outcome can be a replacement or a full or partial refund.</p></EditorialSection>
    <EditorialSection title="M-Pesa refunds"><p>The studio sends approved refunds through M-Pesa and then records the transfer. If a refund is shown as recorded but you have not received it, contact the studio with your order and return references. Never send your PIN or one-time code.</p><p>If a payment is confirmed after checkout has closed, the order is not dispatched. The studio checks the payment and arranges a full refund. Do not make a second payment for that order.</p></EditorialSection>
    <EditorialSection title="Custom artwork"><p>Check the scope, preparation time and special conditions on your current quotation before accepting. If you need to change or cancel an accepted commission, contact the studio with your custom request reference.</p></EditorialSection>
  </EditorialPage>;
}
