"use client";

import Link from "next/link";
import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { StoreProduct } from "./types";

type CartLine = { productId: string; quantity: number; slug: string; name: string; displayPrice: string; imageUrl: string | null; availability: string; productType: StoreProduct["productType"] };
type CartContextValue = { lines: CartLine[]; ready: boolean; add: (product: StoreProduct, quantity?: number) => void; setQuantity: (id: string, quantity: number) => void; remove: (id: string) => void };
const STORAGE_KEY = "atelier-cart-v1";
const CartContext = createContext<CartContextValue | null>(null);

export function CartStateProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      let savedLines: CartLine[] = [];
      try {
        const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
        if (Array.isArray(saved)) savedLines = saved.filter((line): line is CartLine => Boolean(
          line && typeof line.productId === "string" && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 99 &&
          typeof line.name === "string" && typeof line.slug === "string" && typeof line.displayPrice === "string" &&
          typeof line.availability === "string" && (line.imageUrl === null || typeof line.imageUrl === "string") &&
          (line.productType === "READY_MADE" || line.productType === "MADE_TO_ORDER")
        ));
      } catch { window.localStorage.removeItem(STORAGE_KEY); }
      setLines(savedLines);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);
  useEffect(() => { if (ready) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)); }, [lines, ready]);
  const add = useCallback((product: StoreProduct, quantity = 1) => setLines((current) => {
    const existing = current.find((line) => line.productId === product.id);
    return existing
      ? current.map((line) => line.productId === product.id ? { ...line, quantity: line.quantity + quantity } : line)
      : [...current, { productId: product.id, quantity, slug: product.slug, name: product.name, displayPrice: product.price, imageUrl: product.imageUrl, availability: product.availability, productType: product.productType }];
  }), []);
  const setQuantity = useCallback((id: string, quantity: number) => {
    if (!Number.isInteger(quantity)) return;
    setLines((current) => quantity < 1 ? current.filter((line) => line.productId !== id) : current.map((line) => line.productId === id ? { ...line, quantity: Math.min(quantity, 99) } : line));
  }, []);
  const remove = useCallback((id: string) => setLines((current) => current.filter((line) => line.productId !== id)), []);
  const value = useMemo(() => ({ lines, ready, add, setQuantity, remove }), [lines, ready, add, setQuantity, remove]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartStateProvider");
  return context;
}

export function AddToBag({ product, disabled = false }: { product: StoreProduct; disabled?: boolean }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  return <div><button type="button" disabled={disabled} onClick={() => { add(product); setAdded(true); window.setTimeout(() => setAdded(false), 1800); }} className="flex min-h-12 w-full items-center justify-center bg-[#252923] px-6 text-[10px] uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#41463e] disabled:cursor-not-allowed disabled:opacity-50">{disabled ? "Currently unavailable" : added ? "Added to bag" : "Add to bag"}</button>{added && <p role="status" className="mt-2 text-center text-xs text-[#55756e]">Added to your bag. <Link href="/cart" className="underline underline-offset-2">View bag</Link></p>}</div>;
}

export function CartLink() {
  const { lines, ready } = useCart();
  const count = lines.reduce((sum, item) => sum + item.quantity, 0);
  return <Link href="/cart" className="flex items-center gap-2" aria-label={`Shopping bag, ${ready ? count : 0} items`}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth="1.4"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg><span className="hidden sm:inline">Bag ({ready ? count : 0})</span></Link>;
}

export function CartContents() {
  const { lines, ready, setQuantity, remove } = useCart();
  const estimatedSubtotal = lines.reduce((sum, line) => {
    const amount = Number(line.displayPrice.replace(/[^0-9.]/g, ""));
    return Number.isFinite(amount) ? sum + amount * line.quantity : sum;
  }, 0);
  if (!ready) return <p className="py-20 text-center text-sm text-[#77766f]">Loading your bag…</p>;
  if (!lines.length) return <div className="py-20 text-center"><p className="font-[family-name:var(--font-display)] text-3xl text-[#252923]">Your bag is waiting for something lovely.</p><p className="mt-3 text-sm text-[#77766f]">Explore the collection and add a piece to begin.</p><Link href="/shop" className="mt-7 inline-flex min-h-12 items-center bg-[#252923] px-6 text-[10px] uppercase tracking-[0.15em] text-white">Explore artwork</Link></div>;
  return <div className="grid gap-12 lg:grid-cols-[1fr_340px]">
    <div className="divide-y divide-[#e5e0d7]">{lines.map((line) => <article key={line.productId} className="grid grid-cols-[96px_1fr] gap-4 py-5 sm:grid-cols-[128px_1fr_auto] sm:gap-6">
      <Link href={`/shop/${line.slug}`} className="relative block aspect-[.8/1] overflow-hidden bg-[#e8e3da]">{line.imageUrl ? <Image src={line.imageUrl} alt="" fill unoptimized sizes="128px" className="object-cover"/> : <div className="h-full w-full bg-[#ddd8ce]"/>}</Link>
      <div className="min-w-0 py-1"><Link href={`/shop/${line.slug}`} className="font-[family-name:var(--font-display)] text-2xl text-[#252923]">{line.name}</Link><p className="mt-1 text-xs text-[#77766f]">{line.availability}</p><p className="mt-2 text-xs text-[#64645e]">{line.displayPrice} <span className="text-[#99968e]">· estimate</span></p><button onClick={() => remove(line.productId)} className="mt-4 border-b border-[#bcb6aa] pb-1 text-[9px] uppercase tracking-[0.12em] text-[#77766f]">Remove</button></div>
      <div className="col-span-2 flex items-center justify-between sm:col-span-1 sm:justify-end sm:self-start sm:pt-2"><label className="sr-only" htmlFor={`quantity-${line.productId}`}>Quantity for {line.name}</label><div className="flex h-9 items-center border border-[#d8d3c9]"><button type="button" aria-label={`Decrease ${line.name} quantity`} onClick={() => setQuantity(line.productId, line.quantity - 1)} className="w-9 text-lg">−</button><input id={`quantity-${line.productId}`} type="number" min={1} max={99} value={line.quantity} onChange={(event) => { const value = Number(event.target.value); if (event.target.value !== "") setQuantity(line.productId, value); }} className="w-10 text-center text-xs outline-none"/><button type="button" aria-label={`Increase ${line.name} quantity`} onClick={() => setQuantity(line.productId, line.quantity + 1)} className="w-9 text-lg">+</button></div></div>
    </article>)}</div>
    <aside className="h-fit border border-[#e5e0d7] bg-white/50 p-6"><h2 className="font-[family-name:var(--font-display)] text-2xl text-[#252923]">Order summary</h2><div className="mt-5 flex justify-between border-b border-[#e5e0d7] pb-4 text-xs"><span className="text-[#77766f]">Estimated subtotal</span><span className="text-[#252923]">KSh {estimatedSubtotal.toLocaleString("en-KE", { maximumFractionDigits: 0 })}</span></div><p className="mt-4 text-xs leading-5 text-[#77766f]">This estimate uses the catalogue price shown when the item was added. We will recheck live prices, stock, delivery, discounts and tax at checkout.</p><Link href="/checkout" className="mt-6 flex min-h-12 items-center justify-center bg-[#252923] px-6 text-[10px] uppercase tracking-[0.15em] text-white hover:bg-[#41463e]">Continue to checkout</Link><p className="mt-3 text-center text-[10px] text-[#77766f]">Sign in or create an account to continue.</p></aside>
  </div>;
}
