import { EditorialPage, EditorialSection } from "@/components/storefront/EditorialPage";

export default function ShippingPage() {
  return <EditorialPage eyebrow="From studio to home" title="Shipping & delivery" intro="We pack artwork with care and will show the available delivery choices and costs before you place an order.">
    <EditorialSection title="Delivery options"><p>Delivery availability, courier, timing and cost depend on destination and artwork. The business will configure launch couriers; until then, shipping arrangements must be confirmed directly with the studio.</p><p>Any delivery fee shown at checkout will be included in the order total before payment.</p></EditorialSection>
    <EditorialSection title="Tracking"><p>After dispatch, tracking details will be shared when available. Some courier bookings may be arranged manually by the studio.</p></EditorialSection>
    <p className="border-l-2 border-[#b49a70] pl-4 text-xs">Draft policy: confirm service areas, dispatch times, packaging approach, and applicable delivery terms before launch.</p>
  </EditorialPage>;
}
