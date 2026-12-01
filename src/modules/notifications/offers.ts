import "server-only";
import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { IdentityError, requireSignedInActor } from "@/modules/identity/service";

// Saving is not a redemption. Checkout still validates cart contents, totals and limits.
export function eligibleOfferFrom(userId: string) {
  return Prisma.sql`FROM coupons c
    LEFT JOIN coupon_claims saved ON saved.coupon_id=c.id AND saved.user_id=${userId}::uuid
    WHERE c.is_active AND c.start_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
      AND (c.expires_at IS NULL OR c.expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
      AND (c.usage_limit IS NULL OR c.usage_limit > (SELECT count(*) FROM coupon_redemptions r WHERE r.coupon_id=c.id))
      AND (c.per_customer_limit IS NULL OR c.per_customer_limit > (SELECT count(*) FROM coupon_redemptions r WHERE r.coupon_id=c.id AND r.user_id=${userId}::uuid))`;
}

export async function savedCheckoutCoupons() {
  const { userId } = await requireSignedInActor();
  return prisma.$queryRaw<{ id: string; code: string }[]>`SELECT c.id, c.code ${eligibleOfferFrom(userId)}
    AND saved.user_id IS NOT NULL ORDER BY saved.claimed_at DESC, c.code`;
}

export async function claimCoupon(couponId: string) {
  const { userId } = await requireSignedInActor();
  return prisma.$transaction(async tx => {
    const visible = await tx.$queryRaw<{ id: string }[]>`SELECT c.id ${eligibleOfferFrom(userId)}
      AND c.id=${couponId}::uuid AND c.published_at IS NOT NULL FOR SHARE OF c`;
    if (!visible.length) throw new IdentityError("OFFER_UNAVAILABLE", "This offer is no longer available to claim.", 404);
    await tx.couponClaim.createMany({ data: { couponId, userId }, skipDuplicates: true });
    await tx.inboxRead.createMany({ data: { eventKey: `offer:${couponId}`, userId }, skipDuplicates: true });
  });
}
