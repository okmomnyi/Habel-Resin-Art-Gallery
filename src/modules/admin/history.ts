import "server-only";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "./auth";
import type { Prisma } from "@/generated/prisma";

export async function studioHistory(stock: boolean, requested: number) {
  await requireAdminActor();
  const size = 25;
  const total = stock ? await prisma.inventoryMovement.count() : await prisma.auditLog.count();
  const pages = Math.max(1, Math.ceil(total / size)), page = Math.min(requested, pages);
  const paging = { take: size, skip: (page - 1) * size, orderBy: [{ createdAt: "desc" }, { id: "desc" }] } satisfies Prisma.AuditLogFindManyArgs;
  const rows = stock
    ? (await prisma.inventoryMovement.findMany({ ...paging, select: { id: true, createdAt: true, movementType: true,
        quantity: true, product: { select: { sku: true } }, variant: { select: { sku: true } }, createdBy: { select: { role: true } } } }))
      .map(r => ({ id: r.id, date: r.createdAt, actor: r.createdBy?.role ?? "SYSTEM", action: r.movementType, detail: `${r.variant?.sku ?? r.product.sku} · Quantity ${r.quantity}` }))
    : (await prisma.auditLog.findMany({ ...paging, select: { id: true, createdAt: true, action: true, entityType: true,
        entityId: true, actor: { select: { role: true } } } }))
      .map(r => ({ id: r.id, date: r.createdAt, actor: r.actor?.role ?? "SYSTEM", action: r.action, detail: [r.entityType, r.entityId].filter(Boolean).join(" · ") }));
  return { page, pages, rows };
}
