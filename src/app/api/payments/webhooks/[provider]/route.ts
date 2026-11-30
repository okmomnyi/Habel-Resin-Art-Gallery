import { after } from "next/server";
import { readBoundedBody } from "@/lib/read-bounded-body";
import { recordMpesaCallback, verifyRecordedPayment } from "@/modules/payments/confirmation";
import { readStkCallback } from "@/modules/payments/providers";

const limit = 16 * 1024;
const tooLarge = () => new Error("CALLBACK_TOO_LARGE");

export async function POST(request: Request, context: { params: Promise<{ provider: string; token?: string }> }) {
  const { provider, token } = await context.params;
  if (provider !== "mpesa") return Response.json({ error: { code: "PROVIDER_NOT_FOUND" } }, { status: 404 });
  if (!request.body) return Response.json({ error: { code: "INVALID_CALLBACK" } }, { status: 400 });
  if (Number(request.headers.get("content-length")) > limit) return Response.json({ error: { code: "CALLBACK_TOO_LARGE" } }, { status: 413 });
  let callback;
  try { callback = readStkCallback(await readBoundedBody(request.body, limit, tooLarge)); }
  catch (error) {
    const oversized = error instanceof Error && error.message === "CALLBACK_TOO_LARGE";
    return Response.json({ error: { code: oversized ? "CALLBACK_TOO_LARGE" : "INVALID_CALLBACK" } }, { status: oversized ? 413 : 400 });
  }
  try {
    const saved = await recordMpesaCallback(callback, token);
    if (!saved) return Response.json({ error: { code: "UNKNOWN_CALLBACK" } }, { status: 404 });
    if (saved.verify) after(() => verifyRecordedPayment(saved.paymentId));
    return Response.json({ ResultCode: 0, ResultDesc: "Received", received: true, duplicate: saved.duplicate });
  } catch (error) {
    console.error("Could not record M-Pesa callback", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: { code: "CALLBACK_STORAGE_UNAVAILABLE" } }, { status: 503 });
  }
}
