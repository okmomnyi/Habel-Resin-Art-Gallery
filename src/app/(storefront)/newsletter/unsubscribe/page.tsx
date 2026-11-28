import { NewsletterUnsubscribeForm } from "@/components/storefront/NewsletterUnsubscribeForm";

export const metadata = { title: "Unsubscribe", referrer: "no-referrer" as const };

export default async function NewsletterUnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <div className="mx-auto min-h-[60vh] max-w-3xl px-5 py-20 sm:px-8 md:px-12">
    <p className="text-[10px] uppercase tracking-[0.2em] text-[#8c7452]">Studio notes</p>
    <h1 className="mt-3 font-[family-name:var(--font-display)] text-5xl text-[#252923]">Manage your emails</h1>
    <p className="mt-4 text-sm leading-6 text-[#77766f]">Confirm below to withdraw marketing consent for this email address.</p>
    <NewsletterUnsubscribeForm token={token}/>
  </div>;
}
