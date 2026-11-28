import Image from "next/image";
import { EditorialPage } from "@/components/storefront/EditorialPage";
import { siteMedia } from "@/modules/storage/site-media";

export default function OurStoryPage() {
  return <EditorialPage eyebrow="Behind the work" title="Our story" intro="An independent art studio in Kenya, exploring the way resin can hold light, colour and movement.">
    <figure className="mb-10">
      <div className="relative aspect-[1.8/1] overflow-hidden"><Image src={siteMedia.studio} alt="A resin artist pours clear material across a blue circular artwork" fill unoptimized sizes="(max-width: 768px) 100vw, 800px" className="object-cover" /></div>
      <figcaption className="mt-3 text-sm leading-5 text-gallery-secondary">Studio process photograph by Thirdman via Pexels. Image is illustrative, not a photograph of the Habel studio.</figcaption>
    </figure>
    <p>Each piece begins with a material and a question: what happens when colour meets light, when a surface catches a passing shadow, when an object becomes part of a room’s everyday rhythm?</p>
    <p>We make original work in small batches, allowing each piece to develop its own character. The studio is based in Kenya; names, artist biography and final brand story will be added with the owner’s approved details.</p>
    <p><span className="font-medium text-charcoal">Studio note:</span> This is draft brand copy. Please replace it with the artist’s own story before launch.</p>
  </EditorialPage>;
}
