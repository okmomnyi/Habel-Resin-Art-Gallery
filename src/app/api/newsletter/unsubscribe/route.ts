import { z } from "zod";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";
import { readNewsletterUnsubscribeToken } from "@/modules/communications/newsletter";
import { saveMarketingPreference } from "@/modules/communications/marketing";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`newsletter-unsubscribe:${requestClientKey(request)}`, { limit: 10, windowMs: 3_600_000 });
    const { token } = z.object({ token: z.string().min(20).max(600) }).strict().parse(await request.json());
    const email = readNewsletterUnsubscribeToken(token);
    if (!email) return Response.json({ error: { code: "INVALID_UNSUBSCRIBE_LINK", message: "This unsubscribe link is invalid." } }, { status: 400 });
    const providerSync = await saveMarketingPreference({ email, subscribed: false });
    return Response.json({ data: { unsubscribed: true, providerSync } }, { status: ["pending", "not_configured"].includes(providerSync) ? 202 : 200 });
  } catch (error) { return jsonError(error); }
}
