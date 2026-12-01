import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";
import Link from "next/link";

export default function TermsPage() {
  return <EditorialPage eyebrow="Before you order" title="Terms of sale" intro="How the shop takes payment, reserves artwork and handles custom orders.">
    <EditorialSection title="Orders and payment"><p>Prices are in Kenyan shillings. Confirming checkout reserves available stock for ten minutes. Check the final amount, including discounts and delivery, before approving the M-Pesa prompt. Only a verified payment confirms a sale.</p><p>If your account shows a payment under review, do not pay again. <Link className="gallery-link" href="/contact">Contact the studio</Link> with your order number.</p></EditorialSection>
    <EditorialSection title="Made-to-order work"><p>Submitting a request does not place an order. Review the price, delivery, preparation time, expiry and special conditions on the latest quotation. A replacement quotation withdraws the previous unaccepted offer. Accepting creates an order invoice; a separate receipt confirms payment.</p></EditorialSection>
    <EditorialSection title="Cancellations and returns"><p>You can cancel unpaid checkout before payment is completed. For a paid order or accepted commission, contact the studio rather than placing a second order. See <Link href="/returns" className="gallery-link">Returns &amp; damage</Link> for reporting, review and refunds.</p></EditorialSection>
  </EditorialPage>;
}
