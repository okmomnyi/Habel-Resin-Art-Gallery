import "server-only";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "@/modules/admin/auth";
import { formatKes, parseKes } from "@/modules/orders/money";

export async function listAdminShippingOptions() {
  await requireAdminActor();
  return prisma.shippingOption.findMany({ orderBy: [{ displayOrder: "asc" }, { name: "asc" }] });
}

export async function createAdminShippingOption(actorId: string, input: { code: string; name: string; amount: string; estimatedDays?: number; provider: string; displayOrder: number; isActive: boolean }) {
  return prisma.$transaction(async (tx) => {
    const option = await tx.shippingOption.create({ data: { ...input, amount: formatKes(parseKes(input.amount)) } });
    await tx.auditLog.create({ data: { actorId, action: "SHIPPING_OPTION_CREATED", entityType: "ShippingOption", entityId: option.id, afterData: { code: option.code, name: option.name, amount: option.amount.toFixed(2), provider: option.provider, isActive: option.isActive } } });
    return option;
  });
}

export async function updateAdminShippingOption(actorId: string, id: string, input: { code?: string; name?: string; amount?: string; estimatedDays?: number; provider?: string; displayOrder?: number; isActive?: boolean }) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.shippingOption.findUniqueOrThrow({ where: { id } });
    const data = { ...input, ...(input.amount !== undefined ? { amount: formatKes(parseKes(input.amount)) } : {}) };
    const option = await tx.shippingOption.update({ where: { id }, data });
    await tx.auditLog.create({ data: { actorId, action: "SHIPPING_OPTION_UPDATED", entityType: "ShippingOption", entityId: id, beforeData: { code: before.code, name: before.name, amount: before.amount.toFixed(2), isActive: before.isActive }, afterData: { code: option.code, name: option.name, amount: option.amount.toFixed(2), isActive: option.isActive } } });
    return option;
  });
}
