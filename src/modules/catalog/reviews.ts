import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "@/modules/admin/auth";
import { IdentityError, requireVerifiedCustomer } from "@/modules/identity/service";
import { lockOrder } from "@/modules/payments/service";

export async function submitReview(input: unknown) {
  const { userId } = await requireVerifiedCustomer();
  const { orderId, productId, rating, comment } = z.object({ orderId: z.uuid(), productId: z.uuid(),
    rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1500).optional() }).strict().parse(input);
  return prisma.$transaction(async tx => {
    try { await lockOrder(tx, orderId, userId); }
    catch (error) {
      if (!(error instanceof Error) || error.message !== "ORDER_NOT_FOUND") throw error;
      throw new IdentityError("REVIEW_NOT_ELIGIBLE", "A delivered purchase of this artwork is required.", 403);
    }
    const purchased = await tx.order.findFirst({ where: { id: orderId, userId, status: "DELIVERED",
      paymentStatus: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] }, items: { some: { productId } } }, select: { id: true } });
    if (!purchased) throw new IdentityError("REVIEW_NOT_ELIGIBLE", "A delivered purchase of this artwork is required.", 403);
    const created = await tx.review.createMany({ data: { orderId, productId, userId, rating, comment: comment || null }, skipDuplicates: true });
    if (!created.count) throw new IdentityError("ALREADY_REVIEWED", "You have already reviewed this piece for this order.", 409);
  });
}

export async function pendingReviews() {
  await requireAdminActor();
  return prisma.review.findMany({ where: { moderatedAt: null, isApproved: false }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 50,
    select: { id: true, rating: true, comment: true, createdAt: true, product: { select: { name: true } } } });
}

export async function moderateReview(id: string, input: unknown) {
  const { userId } = await requireAdminActor();
  const { approved } = z.object({ approved: z.boolean() }).strict().parse(input);
  z.uuid().parse(id);
  return prisma.$transaction(async tx => {
    const changed = await tx.review.updateMany({ where: { id, moderatedAt: null, isApproved: false }, data: { isApproved: approved, moderatedAt: new Date() } });
    if (!changed.count) throw new IdentityError("REVIEW_NOT_PENDING", "This review is no longer awaiting moderation.", 409);
    await tx.auditLog.create({ data: { actorId: userId, action: approved ? "REVIEW_APPROVED" : "REVIEW_DECLINED", entityType: "Review", entityId: id } });
  });
}
