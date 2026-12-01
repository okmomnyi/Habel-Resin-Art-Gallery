import "server-only";
import { Prisma, type OrderStatus } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { requireAdminActor } from "@/modules/admin/auth";
import { IdentityError, requireSignedInActor } from "@/modules/identity/service";
import { eligibleOfferFrom } from "./offers";

export type InboxScope = "customer" | "staff";
type FeedRow = { key: string; kind: OrderStatus | "offer" | "commission" | "return" | "quote"; ref: string; target: string; at: Date; unread: boolean };
export const inboxPageSize = 15;
const viewer = (scope: InboxScope) => scope === "staff" ? requireAdminActor() : requireSignedInActor();

// Project committed business events, not email payloads or internal history notes.
function feed(scope: InboxScope, userId: string) {
  const orders = Prisma.sql`SELECT ${scope + "-order:"}::text || h.id AS key, h.new_status::text AS kind,
      o.order_number AS ref, o.id AS target, h.created_at AS at
    FROM order_status_history h JOIN orders o ON o.id=h.order_id
    WHERE h.old_status IS DISTINCT FROM h.new_status AND ${scope === "staff"
      ? Prisma.sql`h.new_status IN ('CONFIRMED','REFUND_PENDING')`
      : Prisma.sql`o.user_id=${userId}::uuid AND h.new_status <> 'PENDING_PAYMENT'`}`;
  if (scope === "staff") return Prisma.sql`${orders}
    UNION ALL SELECT 'commission:'||id, 'commission', tracking_number, id, created_at FROM custom_requests
    UNION ALL SELECT 'return:'||id, 'return', tracking_number, id, submitted_at FROM return_requests`;
  return Prisma.sql`${orders}
    UNION ALL SELECT 'quote:'||q.id, 'quote', r.tracking_number, q.id, COALESCE(q.sent_at,q.created_at)
      FROM quotations q JOIN custom_requests r ON r.id=q.custom_request_id
      WHERE r.user_id=${userId}::uuid AND r.status='QUOTED' AND q.status='SENT' AND q.expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
    UNION ALL SELECT 'offer:'||c.id, 'offer', '', c.id, GREATEST(c.start_at,c.published_at)
      ${eligibleOfferFrom(userId)} AND c.published_at IS NOT NULL`;
}

function countedFeed(scope: InboxScope, userId: string) {
  return Prisma.sql`FROM (${feed(scope, userId)}) f
    LEFT JOIN inbox_reads r ON r.event_key=f.key AND r.user_id=${userId}::uuid`;
}

export async function unreadNotifications(scope: InboxScope) {
  const { userId } = await viewer(scope);
  const [row] = await prisma.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count ${countedFeed(scope, userId)} WHERE r.event_key IS NULL`;
  return row.count;
}

export async function inboxPage(scope: InboxScope, requested: number) {
  const { userId } = await viewer(scope);
  return prisma.$transaction(async tx => {
    const source = countedFeed(scope, userId);
    const [counts] = await tx.$queryRaw<{ total: number; unread: number }[]>`SELECT count(*)::int AS total,
      (count(*) FILTER (WHERE r.event_key IS NULL))::int AS unread ${source}`;
    const pages = Math.max(1, Math.ceil(counts.total / inboxPageSize)), page = Math.min(requested, pages);
    const rows = await tx.$queryRaw<FeedRow[]>`SELECT f.*, r.event_key IS NULL AS unread ${source}
      ORDER BY f.at DESC, f.key DESC LIMIT ${inboxPageSize} OFFSET ${(page - 1) * inboxPageSize}`;
    const ids = rows.filter(r => r.kind === "offer").map(r => r.target);
    const offers = ids.length ? await tx.coupon.findMany({ where: { id: { in: ids } }, select: {
      id: true, code: true, discountType: true, discountValue: true, minimumOrderValue: true, maximumDiscount: true, expiresAt: true,
      claims: { where: { userId }, select: { claimedAt: true } }, _count: { select: { products: true, categories: true } },
    } }) : [];
    return { rows, offers, unread: counts.unread, page, pages };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function markNotificationsRead(scope: InboxScope, keys: string[]) {
  const { userId } = await viewer(scope);
  const unique = [...new Set(keys)];
  await prisma.$transaction(async tx => {
    const visible = await tx.$queryRaw<{ key: string }[]>`SELECT key FROM (${feed(scope, userId)}) f WHERE f.key IN (${Prisma.join(unique)})`;
    if (visible.length !== unique.length) throw new IdentityError("NOTICE_UNAVAILABLE", "These updates are no longer available. Refresh your notifications.", 404);
    await tx.inboxRead.createMany({ data: visible.map(row => ({ userId, eventKey: row.key })), skipDuplicates: true });
  });
}
