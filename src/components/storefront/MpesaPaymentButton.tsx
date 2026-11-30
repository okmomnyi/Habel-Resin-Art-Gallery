"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function MpesaPaymentButton({ orderId, disabled = false, onBusyChange }: { orderId: string; disabled?: boolean; onBusyChange?: (busy: boolean) => void }) {
  const router = useRouter();
  const statusUrl = `/account/orders/payment-return?orderId=${encodeURIComponent(orderId)}`;
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  async function pay() {
    setBusy(true); onBusyChange?.(true); setError("");
    try {
      const response = await fetch("/api/payments/mpesa/initiate", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, idempotencyKey: crypto.randomUUID() }) });
      const result = await response.json() as { data?: { status: string }; error?: { code?: string; message?: string } };
      if (!response.ok || !result.data) {
        if (result.error?.code === "MPESA_REQUEST_OUTCOME_UNKNOWN" || result.error?.code === "PAYMENT_RECONCILIATION_REQUIRED") setStarted(true);
        throw new Error(result.error?.message || "We could not start payment.");
      }
      if (result.data.status !== "PROCESSING") throw new Error("A payment request is being prepared. Check your order before trying again.");
      setStarted(true);
      router.push(statusUrl);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Payment could not be started."); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <div className="mt-3">
    {!started && <><p className="text-xs leading-5 text-muted">The M-Pesa prompt goes to the phone number saved with this order.</p>
      <button type="button" disabled={busy || disabled} onClick={pay} className="mt-3 min-h-12 bg-charcoal px-6 text-[10px] uppercase tracking-[0.14em] text-on-action disabled:opacity-50">{busy ? "Sending M-Pesa prompt…" : "Pay with M-Pesa"}</button></>}
    {started && !error && <p role="status" className="text-sm">Check your phone for the prompt. Your order is confirmed only after Safaricom verifies payment.</p>}
    {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
    {started && <Link href={statusUrl} className="gallery-link text-sm">View payment status</Link>}
  </div>;
}
