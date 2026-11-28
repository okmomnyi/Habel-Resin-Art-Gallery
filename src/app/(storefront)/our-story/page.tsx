import { ArtworkPlaceholder } from "@/components/storefront/ArtworkPlaceholder";
import { EditorialPage } from "@/components/storefront/EditorialPage";

export default function OurStoryPage() {
  return <EditorialPage eyebrow="Behind the work" title="Our story" intro="An independent art studio in Kenya, exploring the way resin can hold light, colour and movement.">
    <div className="mb-10 aspect-[1.8/1]"><ArtworkPlaceholder className="h-full" label="Studio photography placeholder — replace with approved brand photography" index={2}/></div>
    <p>Each piece begins with a material and a question: what happens when colour meets light, when a surface catches a passing shadow, when an object becomes part of a room’s everyday rhythm?</p>
    <p>We make original work in small batches, allowing each piece to develop its own character. The studio is based in Kenya; names, artist biography and final brand story will be added with the owner’s approved details.</p>
    <p><span className="font-medium text-[#252923]">Studio note:</span> This is draft brand copy. Please replace it with the artist’s own story before launch.</p>
  </EditorialPage>;
}
