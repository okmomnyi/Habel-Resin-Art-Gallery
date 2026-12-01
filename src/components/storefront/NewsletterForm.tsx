import Link from "next/link";

export function NewsletterForm() {
  return <div><p className="mb-3 text-sm text-gallery-copy">Studio notes are optional. Subscribe or unsubscribe in your verified customer account.</p>
    <Link href="/account?section=profile#studio-notes" className="gallery-button">Manage studio notes</Link></div>;
}
