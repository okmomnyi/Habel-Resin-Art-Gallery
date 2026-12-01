import { z } from "zod";
import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { getCurrentActor } from "@/modules/identity/service";
import { inboxPageSize, markNotificationsRead, unreadNotifications } from "@/modules/notifications/inbox";

export async function GET() {
  try {
    const actor = await getCurrentActor();
    const staff = actor?.role === "ADMIN";
    const unread = actor && (!staff || actor.secondFactorVerified) ? await unreadNotifications(staff ? "staff" : "customer") : null;
    return Response.json({ data: { unread, href: staff ? (actor.secondFactorVerified ? "/admin/notifications" : "/admin/mfa") : "/account?section=notifications" } },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch (error) { return jsonError(error); }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { scope, keys } = z.object({ scope: z.enum(["staff", "customer"]), keys: z.array(z.string().min(1).max(64)).min(1).max(inboxPageSize) }).strict().parse(await readJson(request));
    await markNotificationsRead(scope, keys);
    return Response.json({ data: { read: true } });
  } catch (error) { return jsonError(error); }
}
