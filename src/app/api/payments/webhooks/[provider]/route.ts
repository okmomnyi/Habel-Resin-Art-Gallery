import { getPaymentProvider } from "@/modules/payments/providers";
import { applyVerifiedPaymentEvent } from "@/modules/payments/service";
import { prisma } from "@/lib/db";
import { IntegrationNotConfiguredError } from "@/modules/payments/contracts";

export async function POST(_request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  try {
    if (provider !== "mpesa") return Response.json({ error: { code: "PROVIDER_NOT_FOUND" } }, { status: 404 });
    const adapter = getPaymentProvider(provider);
    const event = await adapter.verifyWebhook(new Uint8Array(await _request.arrayBuffer()), _request.headers);
    const applied = await applyVerifiedPaymentEvent(prisma, adapter, event);
    return Response.json({ received: true, duplicate: applied.duplicate }, { status: 200 });
  } catch (error) {
    if (error instanceof IntegrationNotConfiguredError) return Response.json({ error: { code: error.code } }, { status: 503 });
    console.error("Payment webhook rejected", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: { code: "WEBHOOK_REJECTED" } }, { status: 400 });
  }
}
