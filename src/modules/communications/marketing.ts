import "server-only";
import { prisma } from "@/lib/db";
import { queueCommerceMail } from "./commerce-mail";

type Preference = { email: string; subscribed: false; userId?: string } | { email: string; subscribed: true; userId: string };
type SyncResult = "sent" | "pending" | "not_configured" | "unchanged";

function newsletterList(value?: string) {
  const n = Number(value);
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(n) && n <= 2147483647 ? n : null;
}

function legacyLists(value?: string): number[] | null {
  if (value === "none") return [];
  if (!value) return null;
  const ids = value.split(",").map(v => newsletterList(v.trim()));
  return ids.every((id): id is number => id !== null) ? ids : null;
}

export async function saveMarketingPreference(input: Preference): Promise<SyncResult> {
  const email = input.email.trim().toLowerCase();
  const id = await prisma.$transaction(async tx => {
    // Also serialize first-time subscriptions, when there is no row to lock yet.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
    const current = await tx.newsletterSubscription.findUnique({ where: { email } });
    if ((!current || !!current.unsubscribedAt) === !input.subscribed) return current?.syncDueAt ? current.id : null;
    const now = new Date();
    const consent = await tx.consentRecord.create({ data: { email, userId: input.userId, consentType: "MARKETING", granted: input.subscribed,
      source: input.userId ? "ACCOUNT_STUDIO_NOTES_V2" : "NEWSLETTER_UNSUBSCRIBE_LINK", noticeVersion: "verified-account-v1",
      grantedAt: input.subscribed ? now : null, withdrawnAt: input.subscribed ? null : now } });
    const changes = { consentRecordId: consent.id, unsubscribedAt: input.subscribed ? null : now, syncDueAt: now, syncAttempts: 0 };
    const row = await tx.newsletterSubscription.upsert({ where: { email }, create: { email, ...changes }, update: { ...changes, ...(input.subscribed ? { subscribedAt: now } : {}) } });
    return row.id;
  });
  if (!id) return "unchanged";
  return syncMembership(id);
}

async function syncMembership(id: string): Promise<SyncResult> {
  const now = new Date(), lease = new Date(now.getTime() + 60_000);
  const acquired = await prisma.newsletterSubscription.updateMany({ where: { id, syncDueAt: { lte: now }, OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lte: now } }] }, data: { syncLeaseUntil: lease } });
  if (!acquired.count) return "pending";
  const row = await prisma.newsletterSubscription.findUniqueOrThrow({ where: { id }, include: { consentRecord: true } });
  const where = { id, consentRecordId: row.consentRecordId, syncLeaseUntil: lease };
  const apiKey = process.env.BREVO_API_KEY, listId = newsletterList(process.env.BREVO_NEWSLETTER_LIST_ID);
  const historical = row.legacyListsPending ? legacyLists(process.env.BREVO_LEGACY_NEWSLETTER_LIST_IDS) : [];
  try {
    if (!apiKey || historical === null || (!listId && !row.unsubscribedAt)) {
      await prisma.newsletterSubscription.updateMany({ where, data: { syncDueAt: new Date(Date.now() + 5 * 60_000) } });
      return "not_configured";
    }
    const remove = new Set(historical);
    if (row.syncedListId) remove.add(row.syncedListId);
    if (listId) { if (row.unsubscribedAt) remove.add(listId); else remove.delete(listId); }
    if (remove.size) {
      const res = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(row.email)}`, { method: "PUT",
        headers: { "api-key": apiKey, "content-type": "application/json" }, body: JSON.stringify({ unlinkListIds: [...remove] }), redirect: "error", signal: AbortSignal.timeout(8000) });
      if (!res.ok && res.status !== 404) throw new Error(`List removal HTTP ${res.status}`);
    }
    if (!row.unsubscribedAt && listId) {
      // Remember the target before the provider call: a timeout can still mean the remote add happened.
      const current = await prisma.newsletterSubscription.updateMany({ where, data: { syncedListId: listId } });
      if (!current.count) return "pending";
      const res = await fetch("https://api.brevo.com/v3/contacts", { method: "POST", headers: { "api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({ email: row.email, listIds: [listId], updateEnabled: true }), redirect: "error", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`List addition HTTP ${res.status}`);
    }
    return await prisma.$transaction(async tx => {
      const applied = await tx.newsletterSubscription.updateMany({ where, data: { syncDueAt: null, syncAttempts: 0, legacyListsPending: false, syncedListId: row.unsubscribedAt ? null : listId } });
      if (!applied.count) return "pending" as const;
      if (!row.unsubscribedAt && row.consentRecord.userId && row.consentRecord.source === "ACCOUNT_STUDIO_NOTES_V2") {
        await queueCommerceMail(tx, `welcome:${row.consentRecordId}`, row.consentRecord.userId);
      }
      return "sent" as const;
    });
  } catch (error) {
    const delay = Math.min(60, 2 ** Math.min(row.syncAttempts, 6)) * 60_000;
    console.error("Newsletter list sync failed; retry scheduled", id, error instanceof Error ? error.name : "unknown");
    await prisma.newsletterSubscription.updateMany({ where, data: { syncDueAt: new Date(Date.now() + delay), syncAttempts: { increment: 1 } } });
    return "pending";
  } finally {
    await prisma.newsletterSubscription.updateMany({ where: { id, syncLeaseUntil: lease }, data: { syncLeaseUntil: null } });
  }
}

export async function retryMemberships() {
  const now = new Date();
  const listId = newsletterList(process.env.BREVO_NEWSLETTER_LIST_ID);
  if (listId) await prisma.newsletterSubscription.updateMany({ where: { unsubscribedAt: null, syncDueAt: null, syncedListId: { not: listId } }, data: { syncDueAt: now } });
  const rows = await prisma.newsletterSubscription.findMany({ where: { syncDueAt: { lte: now }, OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lte: now } }] },
    select: { id: true }, orderBy: [{ syncDueAt: "asc" }, { id: "asc" }], take: 8 });
  const results = await Promise.all(rows.map(row => syncMembership(row.id)));
  return { checked: rows.length, synced: results.filter(r => r === "sent").length };
}
