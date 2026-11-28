import { createHash, timingSafeEqual } from "node:crypto";
import { expirePendingOrders } from "@/modules/orders/expiration";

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
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "ORDER_EXPIRY_FAILED", message: "Could not expire pending orders." } }, { status: 503 });
  }
}
