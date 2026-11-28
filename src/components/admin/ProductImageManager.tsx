"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";

type ProductImage = { id: string; imageUrl: string; altText: string; isPrimary: boolean; displayOrder: number };
type SignedUpload = { storageKey: string; imageUrl: string; contentType: string; maxBytes: number };

export function ProductImageManager({ productId, initialImages }: { productId: string; initialImages: ProductImage[] }) {
  const [images, setImages] = useState(initialImages);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const altText = String(data.get("altText") ?? "").trim();
    const isPrimary = data.get("isPrimary") === "on";
    if (!(file instanceof File) || !file.size) { setMessage("Choose an image file first."); return; }
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 8 * 1024 * 1024) { setMessage("Choose a JPG, PNG, WebP or AVIF image up to 8 MB."); return; }
    if (altText.length < 5 || altText.length > 180) { setMessage("Add useful alternative text between 5 and 180 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const signedResponse = await fetch("/api/admin/uploads/sign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, contentType: file.type }) });
      const signedJson = await signedResponse.json() as { data?: SignedUpload; error?: { message?: string } };
      if (!signedResponse.ok || !signedJson.data) throw new Error(signedJson.error?.message || "Could not prepare secure image upload.");
      const signed = signedJson.data;
      if (file.size > signed.maxBytes) throw new Error("Choose an image up to 8 MB.");
      const uploadUrl = new URLSearchParams({ productId, storageKey: signed.storageKey });
      const uploadedResponse = await fetch(`/api/admin/uploads?${uploadUrl}`, { method: "POST", headers: { "Content-Type": signed.contentType }, body: file });
      const uploadResult = await uploadedResponse.json() as { error?: { message?: string } };
      if (!uploadedResponse.ok) throw new Error(uploadResult.error?.message || "Image upload did not complete. Please try again.");
      const saveResponse = await fetch(`/api/admin/products/${productId}/images`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: signed.storageKey, altText, isPrimary }) });
      const saved = await saveResponse.json() as { data?: ProductImage; error?: { message?: string } };
      if (!saveResponse.ok || !saved.data) throw new Error(saved.error?.message || "Image uploaded but could not be attached to the product.");
      setImages((current) => [...current.map((image) => isPrimary ? { ...image, isPrimary: false } : image), saved.data!]);
      form.reset(); setMessage("Artwork image saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Image upload failed."); }
    finally { setBusy(false); }
  }

  async function remove(imageId: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${productId}/images`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ imageId }) });
      const result = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || "Could not remove the image.");
      setImages((current) => { const next = current.filter((image) => image.id !== imageId); if (next.length && !next.some((image) => image.isPrimary)) next[0].isPrimary = true; return [...next]; });
      setMessage("Image removed.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Image could not be removed."); }
    finally { setBusy(false); }
  }

  return <section className="border border-border bg-white p-5 md:p-7">
    <p className="text-[10px] uppercase tracking-[0.16em] text-sage">Artwork media</p><h2 className="mt-2 font-serif text-2xl">Product images</h2>
    <p className="mt-2 text-xs leading-5 text-muted">JPG, PNG, WebP or AVIF · 8 MB maximum · write alt text describing the artwork.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{images.map((image) => <figure key={image.id} className="border border-border p-2"><div className="relative aspect-square bg-[#eee9e0]"><Image src={image.imageUrl} alt={image.altText} fill unoptimized sizes="260px" className="object-cover"/></div><figcaption className="flex items-center justify-between gap-2 pt-2"><span className="text-[10px] text-muted">{image.isPrimary ? "Primary image" : image.altText}</span><button type="button" disabled={busy} onClick={() => void remove(image.id)} className="text-[10px] underline underline-offset-4 disabled:opacity-50">Remove</button></figcaption></figure>)}</div>
    <form onSubmit={(event) => void upload(event)} className="mt-6 grid gap-3 border-t border-border pt-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
      <label className="grid gap-1.5 text-xs">Choose image<input name="file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required className="min-w-0 text-xs"/></label>
      <label className="grid gap-1.5 text-xs">Alternative text<input name="altText" required minLength={5} maxLength={180} placeholder="Blue resin waves across a round tray" className="h-10 border border-border px-3 text-sm"/></label>
      <label className="flex items-center gap-2 text-xs"><input name="isPrimary" type="checkbox" className="accent-charcoal"/>Set as primary</label>
      <button disabled={busy} className="w-fit bg-charcoal px-5 py-3 text-[10px] uppercase tracking-wider text-white disabled:opacity-50 md:col-span-3">{busy ? "Uploading…" : "Upload artwork image"}</button>
      <p role="status" className="min-h-5 text-xs text-muted md:col-span-3">{message}</p>
    </form>
  </section>;
}
