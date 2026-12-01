"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";

type ProductImage = { id: string; imageUrl: string; altText: string; isPrimary: boolean; displayOrder: number };
type Draft = { id: string; file: File; alt: string; storageKey?: string };
const field = "mt-1 block min-h-11 w-full min-w-0 border border-border bg-surface px-3 text-sm";
const jsonHeaders = { "content-type": "application/json" };

async function reply<T>(response: Response) {
  const result = await response.json() as { data?: T; message?: string; error?: { message?: string } };
  if (!response.ok || !result.data) throw new Error(result.error?.message || "The gallery could not be updated.");
  return { data: result.data, message: result.message };
}

export function ProductImageManager({ productId, initialImages }: { productId: string; initialImages: ProductImage[] }) {
  const [images, setImages] = useState(initialImages);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const endpoint = `/api/admin/products/${productId}/images`;
  const available = Math.max(0, 12 - images.length);

  function choose(files: File[]) {
    if (!files.length) return;
    if (files.length + drafts.length > available) { setMessage(`There are ${available} spaces left. Remove a selected file or choose fewer photos.`); return; }
    if (files.some(f => !/^image\/(jpeg|png|webp|avif)$/.test(f.type) || !f.size || f.size > 8 * 1024 * 1024)) {
      setMessage("Choose JPG, PNG, WebP or AVIF photos, up to 8 MB each. No files were added."); return;
    }
    setDrafts(current => [...current, ...files.map(file => ({ id: crypto.randomUUID(), file, alt: "" }))]); setMessage("");
  }

  async function attach(source: { storageKey: string } | { imageUrl: string }, altText: string) {
    const { data: image } = await reply<ProductImage>(await fetch(endpoint, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ ...source, altText }) }));
    setImages(current => current.some(i => i.id === image.id) ? current : [...current, image]);
  }

  async function upload(event: FormEvent) {
    event.preventDefault(); setBusy(true); let saved = 0;
    try {
      for (const draft of drafts) {
        setMessage(`Saving ${saved + 1} of ${drafts.length}: ${draft.file.name}`);
        let key = draft.storageKey;
        if (!key) {
          const { data: signed } = await reply<{ storageKey: string; contentType: string }>(await fetch("/api/admin/uploads/sign", {
            method: "POST", headers: jsonHeaders, body: JSON.stringify({ productId, contentType: draft.file.type }),
          }));
          const params = new URLSearchParams({ productId, storageKey: signed.storageKey });
          await reply(await fetch(`/api/admin/uploads?${params}`, { method: "POST", headers: { "content-type": signed.contentType }, body: draft.file }));
          key = signed.storageKey;
          setDrafts(current => current.map(d => d.id === draft.id ? { ...d, storageKey: signed.storageKey } : d));
        }
        await attach({ storageKey: key }, draft.alt.trim());
        saved++; setDrafts(current => current.filter(d => d.id !== draft.id));
      }
      setMessage(`${saved} ${saved === 1 ? "photo" : "photos"} saved.`);
    } catch (error) {
      setMessage(`${saved} saved. ${error instanceof Error ? error.message : "Upload failed."} The remaining selections are still here.`);
    } finally { setBusy(false); }
  }

  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, values = new FormData(form); setBusy(true);
    try {
      await attach({ imageUrl: String(values.get("imageUrl")).trim() }, String(values.get("altText")).trim());
      form.reset(); setMessage("Hosted image linked.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not link the image."); }
    finally { setBusy(false); }
  }

  async function change(imageId: string, method: "PATCH" | "DELETE") {
    setBusy(true);
    try {
      const { message: notice } = await reply(await fetch(endpoint, { method, headers: jsonHeaders, body: JSON.stringify({ imageId }) }));
      const { data } = await reply<ProductImage[]>(await fetch(endpoint, { cache: "no-store" }));
      setImages(data); setMessage(notice || (method === "PATCH" ? "Cover photo updated." : "Photo removed."));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update the photo."); }
    finally { setBusy(false); }
  }

  return <section id="photos" className="scroll-mt-5 border border-border bg-surface p-5 md:p-7">
    <h2 className="font-serif text-2xl">Product photos</h2>
    <p className="mt-2 text-sm text-muted">{images.length} of 12 photos. The cover appears first in the shop. Upload images you have permission to publish.</p>
    <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">{images.map(image => <figure key={image.id} className="min-w-0 border border-border p-2">
      <div className="relative aspect-square bg-mat"><Image src={image.imageUrl} alt={image.altText} fill unoptimized sizes="240px" className="object-cover"/></div>
      <figcaption className="mt-2 text-xs"><p className="wrap-anywhere">{image.altText}</p><div className="flex flex-wrap items-center gap-x-3">
        {image.isPrimary ? <strong>Cover photo</strong> : <button disabled={busy} onClick={() => void change(image.id, "PATCH")} className="min-h-11 underline">Make cover</button>}
        <button disabled={busy} onClick={() => void change(image.id, "DELETE")} className="min-h-11 underline">Remove</button>
      </div></figcaption>
    </figure>)}</div>
    <form onSubmit={upload} className="mt-5 border-t border-border pt-4"><fieldset disabled={busy} className="min-w-0 space-y-3">
      <label className="block text-sm font-semibold">Choose photos
        <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={available <= drafts.length}
          onChange={e => { choose(Array.from(e.currentTarget.files ?? [])); e.currentTarget.value = ""; }} className="mt-2 block w-full min-w-0 text-sm"/>
      </label>
      <p className="text-xs text-muted">Select several files at once, up to 8 MB each. Describe what each photo shows.</p>
      {drafts.map(d => <div key={d.id} className="min-w-0 border border-border p-3">
        <label className="block text-sm wrap-anywhere">Description for {d.file.name}
          <input required minLength={5} maxLength={180} value={d.alt} onChange={e => { const alt = e.target.value; setDrafts(current => current.map(i => i.id === d.id ? { ...i, alt } : i)); }} className={field}/>
        </label>
        <button type="button" className="min-h-11 text-xs underline" onClick={() => setDrafts(current => current.filter(i => i.id !== d.id))}>Remove selection</button>
      </div>)}
      <button disabled={!drafts.length} className="gallery-button disabled:opacity-50">{busy ? "Saving…" : "Upload selected photos"}</button>
    </fieldset></form>
    <details className="mt-5 border-t border-border pt-3"><summary className="cursor-pointer py-2 text-sm font-semibold">Use a hosted image link instead</summary>
      <form onSubmit={link}><fieldset disabled={busy || available <= drafts.length} className="min-w-0 space-y-3 text-sm">
        <p className="text-xs leading-5 text-muted">Use a permanent HTTPS image on an approved artwork host. Removing a linked photo only removes it from this gallery.</p>
        <label className="block">Image URL<input type="url" name="imageUrl" required maxLength={2048} className={field}/></label>
        <label className="block">Image description<input name="altText" required minLength={5} maxLength={180} className={field}/></label>
        <button className="gallery-button-outline">Add image link</button>
      </fieldset></form>
    </details>
    <p role="status" className="mt-3 text-sm text-muted">{message}</p>
  </section>;
}
