import "server-only";
import { PrivacyRequestStatus, PrivacyRequestType, Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "./auth";
import { planPrivacyReview } from "./privacy-domain";

export async function listAdminCustomers(query?: string) {
  await requireAdminActor();
  const term = query?.trim().slice(0, 100);
  return prisma.user.findMany({
    where: { role: "CUSTOMER", ...(term ? { OR: [
      { name: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { phone: { contains: term, mode: "insensitive" } },
    ] } : {}) },
    select: {
      id: true, name: true, email: true, phone: true, emailVerifiedAt: true, createdAt: true,
      _count: { select: { orders: true } },
      consentRecords: { where: { consentType: "MARKETING", granted: true, withdrawnAt: null, newsletterSubscription: { is: { unsubscribedAt: null } } },
        take: 1, select: { email: true } },
    },
    orderBy: { createdAt: "desc" }, take: 200,
  }).then((customers) => customers.map((customer) => ({
    id: customer.id, name: customer.name, email: customer.email, phone: customer.phone,
    emailVerified: Boolean(customer.emailVerifiedAt), joinedAt: customer.createdAt,
    orderCount: customer._count.orders,
    marketingConsent: !!customer.emailVerifiedAt && customer.consentRecords.some(c => c.email === customer.email),
  })));
}

export async function listAdminPrivacyRequests() {
  await requireAdminActor();
  return prisma.privacyRequest.findMany({
    include: { assignedTo: { select: { name: true, email: true } } },
    orderBy: [{ status: "asc" }, { receivedAt: "asc" }], take: 300,
  });
}

export async function updatePrivacyRequest(actorId: string, id: string, input: { status: PrivacyRequestStatus; resolution?: string }) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.privacyRequest.findUniqueOrThrow({ where: { id } });
    const plan = planPrivacyReview(before.status, input);
    const updated = await tx.privacyRequest.update({ where: { id }, data: {
      status: plan.status,
      resolution: plan.resolution,
      assignedToId: actorId,
      resolvedAt: plan.resolved ? new Date() : null,
    } });
    await tx.auditLog.create({ data: {
      actorId, action: "PRIVACY_REQUEST_REVIEWED", entityType: "PrivacyRequest", entityId: id,
      beforeData: { status: before.status, resolution: before.resolution } satisfies Prisma.InputJsonObject,
      afterData: { status: updated.status, resolution: updated.resolution, requestType: updated.requestType as PrivacyRequestType } satisfies Prisma.InputJsonObject,
    } });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
