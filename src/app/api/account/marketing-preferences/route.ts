import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { requireVerifiedCustomer } from "@/modules/identity/service";
import { rateLimitIdentity } from "@/modules/identity/rate-limit";
import { saveMarketingPreference } from "@/modules/communications/marketing";

async function account() {
  const actor = await requireVerifiedCustomer();
  return prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { id: true, email: true } });
}
export async function GET() {
  try {
    const user = await account();
    const row = await prisma.newsletterSubscription.findUnique({ where: { email: user.email }, select: { unsubscribedAt: true, syncDueAt: true } });
    return Response.json({ data: { subscribed: !!row && !row.unsubscribedAt, pendingSync: !!row?.syncDueAt } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return jsonError(error); }
}
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await account();
    await rateLimitIdentity(`marketing:${user.id}`, { limit: 10, windowMs: 3_600_000 });
    const { subscribed } = z.object({ subscribed: z.boolean() }).strict().parse(await readJson(request));
    const providerSync = await saveMarketingPreference({ email: user.email, userId: user.id, subscribed });
    return Response.json({ data: { subscribed, providerSync } }, { status: ["pending", "not_configured"].includes(providerSync) ? 202 : 200 });
  } catch (error) { return jsonError(error); }
}
