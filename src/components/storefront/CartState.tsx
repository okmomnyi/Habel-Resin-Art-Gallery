"use client";

import Link from "next/link";
import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { StoreProduct } from "./types";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { GalleryIcon } from "@/components/GalleryIcon";
import { NavigationLink } from "@/components/NavigationLink";
import { usePathname } from "next/navigation";
import { cartQuantityLimit } from "@/modules/orders/reservation";

type CartLine = { productId: string; quantity: number; availableQuantity?: number | null; slug: string; name: string; displayPrice: string; imageUrl: string | null; availability: string; productType: StoreProduct["productType"] };
type CartContextValue = { lines: CartLine[]; ready: boolean; stockReady: boolean; stockError: string; refreshStock: () => void; add: (product: StoreProduct) => void; setQuantity: (id: string, quantity: number) => void; remove: (id: string) => void };
const STORAGE_KEY = "atelier-cart-v1";
const CartContext = createContext<CartContextValue | null>(null);

export function CartStateProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const pathname = usePathname();
  const ids = lines.map(line => line.productId).sort().join(",");
  const [revision, setRevision] = useState(0);
  const [checked, setChecked] = useState("");
  const [stockError, setStockError] = useState("");
  const refreshStock = useCallback(() => setRevision(n => n + 1), []);
  const checkKey = `${pathname}:${ids}:${revision}`;
  useEffect(() => {
    if (!ids || (pathname !== "/cart" && pathname !== "/checkout")) return;
    const controller = new AbortController();
    const productIds = ids.split(",");
    async function check() {
      try {
        const params = new URLSearchParams(productIds.map(id => ["id", id]));
        const response = await fetch(`/api/cart/availability?${params}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json() as { data?: Record<string, number | null>; error?: { message?: string } };
        const limits = result.data;
        if (!response.ok || !limits || !productIds.every(id => limits[id] === null || (Number.isSafeInteger(limits[id]) && Number(limits[id]) >= 0))) {
          throw new Error(result.error?.message || "Could not check the available stock.");
        }
        if (!controller.signal.aborted) {
          setLines(current => current.map(line => ({ ...line, availableQuantity: limits[line.productId], availability: line.productType === "READY_MADE" ? (limits[line.productId] === 0 ? "Currently unavailable" : "Ready to ship") : line.availability })));
          setStockError(""); setChecked(checkKey);
        }
      } catch (cause) {
        if (!controller.signal.aborted) { setStockError(cause instanceof Error ? cause.message : "Could not check stock."); setChecked(checkKey); }
      }
    }
    void check();
    window.addEventListener("focus", refreshStock);
    return () => { controller.abort(); window.removeEventListener("focus", refreshStock); };
  }, [ids, pathname, checkKey, refreshStock]);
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
  const add = useCallback((product: StoreProduct) => setLines((current) => {
    const existing = current.find((line) => line.productId === product.id);
    if ((existing?.quantity ?? 0) >= cartQuantityLimit(product.availableQuantity) || (!existing && current.length >= 40)) return current;
    return existing
      ? current.map((line) => line.productId === product.id ? { ...line, availableQuantity: product.availableQuantity, quantity: line.quantity + 1 } : line)
      : [...current, { productId: product.id, quantity: 1, availableQuantity: product.availableQuantity, slug: product.slug, name: product.name, displayPrice: product.price, imageUrl: product.imageUrl, availability: product.availability, productType: product.productType }];
  }), []);
  const setQuantity = useCallback((id: string, quantity: number) => {
    if (!Number.isInteger(quantity)) return;
    setLines((current) => quantity < 1 ? current.filter((line) => line.productId !== id) : current.map((line) => line.productId === id && cartQuantityLimit(line.availableQuantity) > 0 ? { ...line, quantity: Math.min(quantity, cartQuantityLimit(line.availableQuantity)) } : line));
  }, []);
  const remove = useCallback((id: string) => setLines((current) => current.filter((line) => line.productId !== id)), []);
  const stockReady = checked === checkKey && !stockError;
  const value = useMemo(() => ({ lines, ready, stockReady, stockError, refreshStock, add, setQuantity, remove }), [lines, ready, stockReady, stockError, refreshStock, add, setQuantity, remove]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartStateProvider");
  return context;
}

export function AddToCart({ product, disabled = false }: { product: StoreProduct; disabled?: boolean }) {
  const { add, lines, ready } = useCart();
  const [added, setAdded] = useState(false);
  const existing = lines.find(line => line.productId === product.id);
  const atLimit = (existing?.quantity ?? 0) >= cartQuantityLimit(product.availableQuantity);
  const full = !existing && lines.length >= 40;
  return <div><button type="button" disabled={!ready || disabled || atLimit || full} onClick={() => { add(product); setAdded(true); window.setTimeout(() => setAdded(false), 1800); }} className="gallery-button w-full disabled:cursor-not-allowed">{disabled ? "Currently unavailable" : atLimit ? "Maximum quantity in cart" : full ? "Cart item limit reached" : added ? "Added to cart" : "Add to cart"}</button>{(added || atLimit || full) && <p role="status" className="mt-2 text-center text-sm text-gallery-green"><Link href="/cart" className="gallery-link">View cart</Link></p>}</div>;
}

export function CartStockNotice() {
  const { stockReady, stockError, refreshStock, lines } = useCart();
  if (stockError) return <p role="alert" className="my-3 text-sm text-status-error">{stockError} <button type="button" onClick={refreshStock} className="underline">Recheck stock</button></p>;
  if (!stockReady) return <p role="status" className="my-3 text-sm">Checking current stock…</p>;
  if (lines.some(line => line.quantity > cartQuantityLimit(line.availableQuantity))) return <p role="alert" className="my-3 text-sm text-status-error">Stock has changed. Reduce the quantity or remove unavailable items in <Link href="/cart" className="underline">your cart</Link>.</p>;
  return null;
}

export function CartLink({ current }: { current: boolean }) {
  const { lines, ready } = useCart();
  const count = lines.reduce((sum, item) => sum + item.quantity, 0);
  return <NavigationLink href="/cart" className="nav-action" aria-label={`Shopping cart, ${ready ? count : 0} items`} aria-current={current ? "page" : undefined} title="Cart">
    <GalleryIcon name="cart"/>
    {ready && count > 0 && <span aria-hidden="true" className="absolute top-0 right-0 rounded-full bg-nav-gold px-1 text-[11px] leading-4 font-bold text-masthead">{count > 99 ? "99+" : count}</span>}
  </NavigationLink>;
}

export function CartContents() {
  const { lines, ready, setQuantity, remove, stockReady } = useCart();
  const canCheckout = stockReady && lines.every(line => line.quantity <= cartQuantityLimit(line.availableQuantity));
  const estimatedSubtotal = lines.reduce((sum, line) => {
    const amount = Number(line.displayPrice.replace(/[^0-9.]/g, ""));
    return Number.isFinite(amount) ? sum + amount * line.quantity : sum;
  }, 0);
  if (!ready) return <LoadingSkeleton label="Loading your cart"/>;
  if (!lines.length) return <div className="py-20 text-center"><p className="font-[family-name:var(--font-display)] text-3xl text-charcoal">Your cart is waiting for something lovely.</p><p className="mt-3 text-sm text-muted">Explore the collection and add a piece to begin.</p><Link href="/shop" className="mt-7 inline-flex min-h-12 items-center bg-charcoal px-6 text-[10px] uppercase tracking-[0.15em] text-on-action">Explore artwork</Link></div>;
  return <div className="grid gap-12 lg:grid-cols-[1fr_340px]">
    <div className="divide-y divide-border">{lines.map((line) => <article key={line.productId} className="grid grid-cols-[96px_1fr] gap-4 py-5 sm:grid-cols-[128px_1fr_auto] sm:gap-6">
      <Link href={`/shop/${line.slug}`} className="relative block aspect-[.8/1] overflow-hidden bg-mat">{line.imageUrl ? <Image src={line.imageUrl} alt="" fill unoptimized sizes="128px" className="object-cover"/> : <div className="h-full w-full bg-frame"/>}</Link>
      <div className="min-w-0 py-1"><Link href={`/shop/${line.slug}`} className="font-[family-name:var(--font-display)] text-2xl text-charcoal">{line.name}</Link><p className="mt-1 text-xs text-muted">{line.availability}</p><p className="mt-2 text-xs text-gallery-copy">{line.displayPrice} <span className="text-gallery-secondary">· estimate</span></p><button onClick={() => remove(line.productId)} className="mt-4 border-b border-frame pb-1 text-[9px] uppercase tracking-[0.12em] text-muted">Remove</button></div>
      <div className="col-span-2 sm:col-span-1 sm:self-start sm:pt-2"><label className="sr-only" htmlFor={`quantity-${line.productId}`}>Quantity for {line.name}</label><div className="inline-flex min-h-9 items-center border border-frame"><button type="button" aria-label={`Decrease ${line.name} quantity`} onClick={() => setQuantity(line.productId, line.quantity - 1)} className="w-9 text-lg">−</button><input id={`quantity-${line.productId}`} type="number" min={1} max={cartQuantityLimit(line.availableQuantity)} disabled={!stockReady || !cartQuantityLimit(line.availableQuantity)} value={line.quantity} onChange={(event) => { const value = Number(event.target.value); if (event.target.value !== "") setQuantity(line.productId, value); }} className="w-10 text-center text-xs outline-none"/><button type="button" disabled={!stockReady || line.quantity >= cartQuantityLimit(line.availableQuantity)} aria-label={`Increase ${line.name} quantity`} onClick={() => setQuantity(line.productId, line.quantity + 1)} className="w-9 text-lg disabled:opacity-40">+</button></div>
        {stockReady && <p className="mt-1 text-xs text-muted">Limit: {cartQuantityLimit(line.availableQuantity)}</p>}</div>
    </article>)}<CartStockNotice/></div>
    <aside className="h-fit border border-border bg-surface/50 p-6"><h2 className="font-[family-name:var(--font-display)] text-2xl text-charcoal">Order summary</h2><div className="mt-5 flex justify-between border-b border-border pb-4 text-xs"><span className="text-muted">Estimated subtotal</span><span className="text-charcoal">KSh {estimatedSubtotal.toLocaleString("en-KE", { maximumFractionDigits: 0 })}</span></div><p className="mt-4 text-xs leading-5 text-muted">This estimate uses the catalogue price shown when the item was added. We will recheck live prices, stock, delivery, discounts and tax at checkout.</p>
      {canCheckout ? <Link href="/checkout" className="gallery-button mt-6 w-full">Continue to checkout</Link> : <button disabled className="gallery-button mt-6 w-full">Continue to checkout</button>}
      <p className="mt-3 text-center text-[10px] text-muted">Sign in or create an account to continue.</p></aside>
  </div>;
}
