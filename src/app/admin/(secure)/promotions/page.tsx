import { CouponManager } from "@/components/admin/CouponManager";
import { listAdminCoupons } from "@/modules/admin/service";
import { requireAdminPageActor } from "@/modules/admin/auth";

export const metadata = { title: "Promotions · Studio" };

export default async function PromotionsPage() {
  await requireAdminPageActor();
  const coupons = await listAdminCoupons();
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Marketing</p><h1 className="mt-2 font-serif text-4xl">Promotions</h1><p className="mt-2 mb-8 max-w-2xl text-sm leading-6 text-muted">Create and pause coupons for the storefront. Checkout revalidates eligibility, limits and discount amounts on the server.</p><CouponManager coupons={coupons.map((coupon) => ({ ...  coupon, publishedAt: coupon.publishedAt?.toISOString() ?? null, discountValue: coupon.discountValue.toFixed(2), minimumOrderValue: coupon.minimumOrderValue?.toFixed(2) ?? null, maximumDiscount: coupon.maximumDiscount?.toFixed(2) ?? null, startAt: coupon.startAt.toISOString(), expiresAt: coupon.expiresAt?.toISOString() ?? null }))}/></div>;
}
