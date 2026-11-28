import Link from "next/link";
import { CartContents } from "@/components/storefront/CartState";

export default function CartPage() {
  return <div className="mx-auto min-h-[70vh] max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 md:px-12 md:pt-16 lg:px-16">
    <nav aria-label="Breadcrumb" className="mb-8 text-[9px] uppercase tracking-[0.15em] text-[#77766f]"><Link href="/">Home</Link><span className="mx-2">/</span>Shopping bag</nav>
    <h1 className="mb-10 font-[family-name:var(--font-display)] text-5xl tracking-[-0.03em] text-[#252923] md:text-6xl">Your bag</h1>
    <CartContents />
  </div>;
}
