import { createHash, timingSafeEqual } from "node:crypto";
import { expirePendingOrders } from "@/modules/orders/expiration";
import { retryCommerceMail } from "@/modules/communications/commerce-mail";
import { retryMpesaConfirmations } from "@/modules/payments/confirmation";
import { retryMemberships } from "@/modules/communications/marketing";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return Response.json({ error: { code: "CRON_NOT_CONFIGURED", message: "Order expiry job is not configured." } }, { status: 503 });
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expectedHash = createHash("sha256").update(secret).digest();
  const suppliedHash = createHash("sha256").update(supplied).digest();
  if (!supplied || !timingSafeEqual(suppliedHash, expectedHash)) return Response.json({ error: { code: "UNAUTHORIZED", message: "Not authorized." } }, { status: 401 });
  try {
    const data = await expirePendingOrders();
    const payments = await retryMpesaConfirmations();
    const newsletter = await retryMemberships();
    const mail = await retryCommerceMail();
    return Response.json({ data: { ...data, payments, mail, newsletter } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Scheduled maintenance failed", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: { code: "MAINTENANCE_FAILED", message: "Could not complete order expiry or email retries." } }, { status: 503 });
  }
}
