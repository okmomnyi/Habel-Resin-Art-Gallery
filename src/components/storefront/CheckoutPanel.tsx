"use client";

import { LoadingSkeleton } from "@/components/LoadingSkeleton";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CartStockNotice, useCart } from "./CartState";
import { cartQuantityLimit } from "@/modules/orders/reservation";
import { allowsTestPickup, testPickupCode } from "@/modules/shipping/test-pickup";

type Address = { id: string; recipientName: string; phone: string; county: string; town: string; area: string | null; isDefault: boolean };
type ShippingOption = { code: string; name: string; amount: string; estimatedDays?: number; provider: string };
type CreatedOrder = { id: string; orderNumber: string; expiresAt: string; serverTime: string; subtotal: string; discount: string; shipping: string; tax: string; total: string; currency: "KES" };

export function CheckoutPanel({ addresses, shippingOptions: configuredOptions, emailVerified }: { addresses: Address[]; shippingOptions: ShippingOption[]; emailVerified: boolean }) {
  const { lines, ready, remove, stockReady, refreshStock } = useCart();
  const shippingOptions = configuredOptions.filter(option => option.code !== testPickupCode || allowsTestPickup(lines));
  const [addressId, setAddressId] = useState(addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? "");
  const [requestedCode, setShippingCode] = useState("");
  const shippingCode = shippingOptions.some(option => option.code === requestedCode) ? requestedCode : shippingOptions[0]?.code ?? "";
  const [couponCode, setCouponCode] = useState("");
  const [order, setOrder] = useState<CreatedOrder | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mpesaStarted, setMpesaStarted] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const orderId = order?.id;
  useEffect(() => {
    if (!deadline || !orderId || cancelled) return;
    const statusUrl = `/account/orders/payment-return?orderId=${encodeURIComponent(orderId)}`;
    function tick() {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        window.clearInterval(timer);
        window.location.replace(statusUrl);
      }
    }
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [deadline, orderId, cancelled]);
  const requestKey = useRef({ signature: "", key: "" });
  const selectedShipping = shippingOptions.find((option) => option.code === shippingCode);
  const itemCount = useMemo(() => lines.reduce((count, line) => count + line.quantity, 0), [lines]);
  const stockValid = stockReady && lines.every(line => line.quantity <= cartQuantityLimit(line.availableQuantity));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const normalizedLines = lines.map(({ productId, quantity }) => ({ productId, quantity })).sort((a, b) => a.productId.localeCompare(b.productId));
    const payload = { lines: normalizedLines, addressId, shippingOptionCode: shippingCode, couponCode: couponCode.trim() || undefined };
    const signature = JSON.stringify(payload);
    if (requestKey.current.signature !== signature) requestKey.current = { signature, key: crypto.randomUUID() };
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, idempotencyKey: requestKey.current.key }),
      });
      const result = await response.json() as { data?: CreatedOrder; error?: { code?: string; message?: string } };
      if (!response.ok || !result.data) {
        if (response.status === 409) refreshStock();
        if (result.error?.code === "CHECKOUT_CLOSED") requestKey.current = { signature: "", key: "" };
        throw new Error(result.error?.message || "We could not create this order.");
      }
      const milliseconds = Date.parse(result.data.expiresAt) - Date.parse(result.data.serverTime);
      setRemaining(Math.max(0, Math.ceil(milliseconds / 1000)));
      setDeadline(Date.now() + milliseconds);
      setOrder(result.data);
      for (const line of lines) remove(line.productId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!order) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, { method: "POST" });
      const result = await response.json() as { data?: { cancelled: boolean }; error?: { message?: string } };
      if (!response.ok || !result.data?.cancelled) throw new Error(result.error?.message || "We could not cancel the order.");
      setCancelled(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function payForOrder() {
    if (!order) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/payments/mpesa/initiate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: order.id, idempotencyKey: crypto.randomUUID() }),
      });
      const result = await response.json() as { data?: { status: string }; error?: { message?: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message || "We could not start payment.");
      if (result.data.status !== "PROCESSING") throw new Error("A payment request is already being prepared. Check payment status before trying again.");
      setMpesaStarted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment could not be started. Please try again.");
    } finally { setBusy(false); }
  }

  if (!ready) return <LoadingSkeleton label="Loading checkout"/>;
  if (order) return <section className="max-w-2xl border border-border bg-surface p-7 sm:p-10">
    <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Order created</p>
    <h2 className="mt-3 font-serif text-4xl">{cancelled ? "Order cancelled" : remaining ? "Complete your payment" : "Payment window closed"}</h2>
    <p className="mt-4 text-sm leading-6 text-muted">Order <strong className="text-charcoal">{order.orderNumber}</strong> {cancelled ? "has been cancelled and its stock reservation released." : remaining ? "is reserved while payment is being confirmed." : "can no longer start a payment. Unpaid stock is released. If you approved a prompt, check the payment status before ordering again."}</p>
    {!cancelled && <Link prefetch={false} href={`/account/orders/payment-return?orderId=${encodeURIComponent(order.id)}`} className="gallery-link mt-3 inline-block text-sm">View order payment status</Link>}
    <dl className="mt-7 space-y-3 border-y border-border py-5 text-sm">{[["Subtotal", order.subtotal], ["Discount", `−${order.discount}`], ["Delivery", order.shipping], ["Tax", order.tax], ["Total", order.total]].map(([label, value]) => <div key={label} className="flex justify-between"><dt className="text-muted">{label}</dt><dd>{order.currency} {value}</dd></div>)}</dl>
    {!cancelled && remaining > 0 && <p className="mt-5 text-sm">Time left for payment confirmation: <strong role="timer" className="tabular-nums">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</strong></p>}
    {!cancelled && remaining > 0 && <div className="mt-7 border-t border-border pt-6"><p className="text-[10px] uppercase tracking-[0.16em] text-sage">Payment</p>{mpesaStarted ? <p className="mt-3 text-xs leading-5 text-muted">An M-Pesa prompt was sent to the phone number saved with your delivery address. Approve it before the deadline. The order is not confirmed until Safaricom confirms payment.</p> : <><p className="mt-3 text-xs leading-5 text-muted">A payment prompt will be sent to the phone number saved with your delivery address.</p><button type="button" disabled={busy} onClick={() => void payForOrder()} className="mt-5 min-h-12 bg-charcoal px-6 text-[10px] uppercase tracking-[0.14em] text-on-action disabled:opacity-50">{busy ? "Sending M-Pesa prompt…" : "Pay with M-Pesa"}</button></>}<div className="mt-4 border border-border px-4 py-3"><p className="text-xs font-medium">Card payment</p><p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted">Coming soon</p></div></div>}
    {error && <p role="alert" className="mt-4 text-sm text-status-error">{error}</p>}
    <div className="mt-6 flex flex-wrap items-center gap-5"><Link href="/account" className="inline-flex border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">View my account</Link>{!cancelled && remaining > 0 && <button type="button" disabled={busy} onClick={() => void cancelOrder()} className="text-xs underline underline-offset-4 disabled:opacity-50">{busy ? "Cancelling…" : "Cancel unpaid order"}</button>}</div>
  </section>;

  if (!lines.length) return <div className="border border-border bg-surface p-8 text-center"><h2 className="font-serif text-3xl">Your cart is empty.</h2><Link className="mt-5 inline-flex border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]" href="/shop">Explore artwork</Link></div>;
  if (!emailVerified) return <div className="border border-border bg-surface p-8"><h2 className="font-serif text-3xl">Verify your email first.</h2><p className="mt-3 text-sm leading-6 text-muted">Checkout is available to customers with an active, verified account.</p><Link href="/account?section=profile#verification" className="mt-5 inline-block border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">Resend verification from Profile</Link></div>;
  if (!addresses.length) return <div className="border border-border bg-surface p-8"><h2 className="font-serif text-3xl">Add a delivery address.</h2><p className="mt-3 text-sm leading-6 text-muted">Save a Kenyan delivery address in your account before checkout.</p><Link href="/account?section=profile#addresses" className="mt-5 inline-block border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">Manage addresses</Link></div>;
  if (!shippingOptions.length) return <div className="border border-border bg-surface p-8"><h2 className="font-serif text-3xl">Delivery is unavailable for this cart.</h2><p className="mt-3 text-sm leading-6 text-muted">{configuredOptions.some(option => option.code === testPickupCode) ? "Test pickup is only available for carts containing exclusively checkout test items." : "The studio has not configured a courier rate yet."} Your cart is saved.</p><Link href="/cart" className="mt-5 inline-block border-b border-gold pb-1 text-xs uppercase tracking-[0.12em]">Return to your cart</Link></div>;

  return <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_340px]">
    <div className="space-y-8">
      <section className="border border-border bg-surface p-6 sm:p-8"><p className="text-[10px] uppercase tracking-[0.2em] text-sage">01 · Delivery address</p><div className="mt-5 space-y-3">{addresses.map((address) => <label key={address.id} className={`flex cursor-pointer gap-3 border p-4 ${addressId === address.id ? "border-charcoal" : "border-border"}`}><input type="radio" name="address" checked={addressId === address.id} onChange={() => setAddressId(address.id)} className="mt-1 accent-charcoal"/><span className="text-sm leading-6"><strong>{address.recipientName}</strong>{address.isDefault && <span className="ml-2 text-[9px] uppercase tracking-wider text-sage">Default</span>}<span className="block text-muted">{address.town}, {address.county} · {address.phone}</span>{address.area && <span className="block text-muted">{address.area}</span>}</span></label>)}</div><Link href="/account?section=profile#addresses" className="mt-4 inline-block text-xs underline underline-offset-4">Manage delivery addresses</Link></section>
      <section className="border border-border bg-surface p-6 sm:p-8"><p className="text-[10px] uppercase tracking-[0.2em] text-sage">02 · Delivery</p><div className="mt-5 space-y-3">{shippingOptions.map((option) => <label key={option.code} className={`flex cursor-pointer items-start justify-between gap-3 border p-4 ${shippingCode === option.code ? "border-charcoal" : "border-border"}`}><span className="flex gap-3"><input type="radio" name="shipping" checked={shippingCode === option.code} onChange={() => setShippingCode(option.code)} className="mt-1 accent-charcoal"/><span className="text-sm"><strong className="block">{option.name}</strong><span className="mt-1 block text-xs text-muted">{option.provider}{option.estimatedDays ? ` · approx. ${option.estimatedDays} days` : ""}</span></span></span><span className="text-sm">KES {option.amount}</span></label>)}</div></section>
      <section className="border border-border bg-surface p-6 sm:p-8"><p className="text-[10px] uppercase tracking-[0.2em] text-sage">03 · Discount</p><label htmlFor="coupon" className="mt-4 block text-xs text-muted">Coupon code (optional)</label><input id="coupon" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} maxLength={40} className="mt-2 h-11 w-full border border-border px-3 text-sm outline-none focus:border-sage sm:max-w-xs"/></section>
    </div>
    <aside className="h-fit border border-border bg-surface p-6"><p className="text-[10px] uppercase tracking-[0.2em] text-sage">04 · Review</p><p className="mt-3 text-sm">{itemCount} {itemCount === 1 ? "piece" : "pieces"}</p><ul className="mt-4 divide-y divide-border">{lines.map((line) => <li key={line.productId} className="flex justify-between gap-3 py-3 text-xs"><span>{line.name} × {line.quantity}<span className="mt-1 block text-muted">Current price rechecked at order creation</span></span><span className="whitespace-nowrap">{line.displayPrice}</span></li>)}</ul><p className="mt-4 text-sm leading-6">Confirming reserves these quantities for ten minutes. Unpaid units become available again when that window ends.</p>{selectedShipping && <p className="mt-4 flex justify-between border-t border-border pt-4 text-sm"><span>Delivery</span><span>KES {selectedShipping.amount}</span></p>}<CartStockNotice/>{error && <p role="alert" className="mt-4 text-sm text-status-error">{error}</p>}<button disabled={busy || !addressId || !shippingCode || !stockValid} className="mt-6 min-h-12 w-full bg-charcoal px-5 text-[10px] uppercase tracking-[0.14em] text-on-action hover:bg-gallery-green disabled:opacity-50">{busy ? "Reserving stock…" : "Confirm order"}</button></aside>
  </form>;
}
