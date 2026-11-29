import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentActor } from "@/modules/identity/service";
import { getConfiguredShippingOptions } from "@/modules/shipping/options";
import { CheckoutPanel } from "@/components/storefront/CheckoutPanel";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const actor = await getCurrentActor();
  if (!actor || actor.role !== "CUSTOMER") redirect("/auth/login?next=%2Fcheckout");
  const [user, addresses, shippingOptions] = await Promise.all([
    prisma.user.findUnique({ where: { id: actor.userId }, select: { emailVerifiedAt: true } }),
    prisma.address.findMany({ where: { userId: actor.userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
    getConfiguredShippingOptions(),
  ]);
  return <div className="mx-auto min-h-[70vh] max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 md:px-12 md:pt-16 lg:px-16">
    <nav aria-label="Breadcrumb" className="mb-8 text-[9px] uppercase tracking-[0.15em] text-muted"><Link href="/">Home</Link><span className="mx-2">/</span><Link href="/cart">Cart</Link><span className="mx-2">/</span>Checkout</nav>
    <div className="mb-10"><p className="text-[10px] uppercase tracking-[0.2em] text-gallery-bronze">A considered journey</p><h1 className="mt-2 font-[family-name:var(--font-display)] text-5xl tracking-[-0.03em] text-charcoal md:text-6xl">Checkout</h1></div>
    {!user?.emailVerifiedAt && <div className="mb-8 border border-border bg-surface p-5 text-sm text-gallery-copy">Verify your email to complete checkout. <Link className="ml-1 underline underline-offset-4" href="/account?section=profile#verification">Open your profile</Link></div>}
    <CheckoutPanel addresses={addresses} shippingOptions={shippingOptions} emailVerified={Boolean(user?.emailVerifiedAt)} />
  </div>;
}
