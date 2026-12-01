"use client";

import { AdminActionButton, AdminJsonForm } from "@/components/admin/AdminJsonForm";

type CouponRow = {
  id: string; code: string; discountType: "PERCENTAGE" | "FIXED_AMOUNT"; discountValue: string;
  minimumOrderValue: string | null; maximumDiscount: string | null; startAt: string; expiresAt: string | null;
  usageLimit: number | null; perCustomerLimit: number | null; isActive: boolean; publishedAt: string | null; _count: { redemptions: number };
};

export function CouponManager({ coupons }: { coupons: CouponRow[] }) {
  const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
    <section className="border border-border bg-surface p-5 sm:p-7">
      <h2 className="font-serif text-2xl">Current offers</h2>
      {!coupons.length ? <p className="mt-4 text-sm text-muted">No coupons have been created.</p> : <div className="mt-5 space-y-3">{coupons.map((coupon) => <article key={coupon.id} className="border border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium tracking-wider">{coupon.code}</p><p className="mt-1 text-xs text-muted">{coupon.discountType === "PERCENTAGE" ? `${coupon.discountValue}% off` : `KSh ${coupon.discountValue} off`}{coupon.minimumOrderValue ? ` · minimum KSh ${coupon.minimumOrderValue}` : ""}{coupon.maximumDiscount ? ` · capped at KSh ${coupon.maximumDiscount}` : ""}</p></div><span className={`text-[10px] uppercase tracking-wider ${coupon.isActive ? "text-sage" : "text-muted"}`}>{coupon.isActive ? "Active" : "Paused"}</span></div>
        <p className="mt-2 text-xs text-muted">{new Date(coupon.startAt).toLocaleString("en-KE")}{coupon.expiresAt ? ` — ${new Date(coupon.expiresAt).toLocaleString("en-KE")}` : " · no expiry"} · {coupon._count.redemptions} redemptions{coupon.usageLimit ? ` of ${coupon.usageLimit}` : ""}{coupon.perCustomerLimit ? ` · ${coupon.perCustomerLimit} per customer` : ""}</p>
        <p className="mt-2 text-sm">{coupon.publishedAt ? "Published to customer notifications during the active offer period." : "Not advertised in customer notifications."}</p>
        <div className="mt-3 flex flex-wrap gap-2"><AdminActionButton endpoint={`/api/admin/coupons/${coupon.id}`} label={coupon.isActive ? "Pause coupon" : "Activate coupon"} body={{ isActive: !coupon.isActive }}/>
          <AdminActionButton endpoint={`/api/admin/coupons/${coupon.id}`} label={coupon.publishedAt ? "Hide from notifications" : "Publish to customer notifications"} body={{ published: !coupon.publishedAt }}/></div>
      </article>)}</div>}
    </section>
    <section className="h-fit border border-border bg-surface p-5 sm:p-7"><p className="text-[10px] uppercase tracking-[0.18em] text-sage">Promotion setup</p><h2 className="mt-2 font-serif text-2xl">Create a store-wide coupon</h2><p className="mt-2 text-xs leading-5 text-muted">New offers apply to all products. Percentage discounts may be capped; usage and per-customer limits are enforced when checkout creates the order.</p>
      <AdminJsonForm endpoint="/api/admin/coupons" method="POST" submitLabel="Create coupon" className="mt-5 grid gap-3" fields={[
        { name: "code", label: "Coupon code", required: true, placeholder: "STUDIO10" },
        { name: "discountType", label: "Discount type", type: "select", required: true, options: [{ value: "PERCENTAGE", label: "Percentage" }, { value: "FIXED_AMOUNT", label: "Fixed KES amount" }] },
        { name: "discountValue", label: "Discount value", required: true, placeholder: "10 or 500.00" },
        { name: "minimumOrderValue", label: "Minimum order (KES)" },
        { name: "maximumDiscount", label: "Maximum discount (KES, percentage only)" },
        { name: "startAt", label: "Starts", type: "datetime-local", required: true, defaultValue: now.toISOString().slice(0, 16) },
        { name: "expiresAt", label: "Expires", type: "datetime-local" },
        { name: "usageLimit", label: "Total redemptions allowed", type: "number" },
        { name: "perCustomerLimit", label: "Redemptions per customer", type: "number" },
      ]}/>
    </section>
  </div>;
}
