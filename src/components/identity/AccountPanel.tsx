"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Account = { name: string; email: string; phone: string | null; verified: boolean };
type Address = {
  id: string; recipientName: string; phone: string; county: string; town: string; area: string | null;
  street: string | null; building: string | null; deliveryInstructions: string | null; isDefault: boolean;
};
type Area = "details" | "addresses" | "verification";
type Feedback = { area: Area; text: string; error: boolean };

const card = "rounded-lg border border-border bg-surface p-5 sm:p-6";
const field = "mt-1.5 block min-h-11 w-full rounded border border-frame bg-ivory px-3 py-2 text-base font-normal";

export function AccountPanel({ account, addresses }: { account: Account; addresses: Address[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function submit(area: Area, url: string, method: string, body: unknown, success: string) {
    setBusy(true); setFeedback(null);
    try {
      const response = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json() as { message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || "Could not save your changes.");
      setFeedback({ area, text: result.message || success, error: false });
      if (area !== "verification") router.refresh();
      return true;
    } catch (cause) {
      setFeedback({ area, text: cause instanceof Error ? cause.message : "Something went wrong.", error: true });
      return false;
    } finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await submit("details", "/api/account/profile", "PATCH", { name: form.get("name"), phone: form.get("phone") }, "Your profile has been saved.")) setEditing(false);
  }

  async function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { ...Object.fromEntries(form), isDefault: form.has("isDefault") };
    if (await submit("addresses", "/api/account/addresses", "POST", payload, "Your address has been saved.")) setAdding(false);
  }

  function notice(area: Area) {
    return feedback?.area === area && <p role={feedback.error ? "alert" : "status"} className={`mt-3 text-sm ${feedback.error ? "text-status-error" : "text-gallery-green"}`}>{feedback.text}</p>;
  }

  return <>
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl font-semibold">Personal details</h2>
        <button type="button" aria-expanded={editing} disabled={busy} onClick={() => setEditing(!editing)} className="gallery-link text-sm">{editing ? "Cancel edit" : "Edit details"}</button>
      </div>
      {editing ? <form onSubmit={saveProfile} className="mt-4 grid gap-4 text-sm font-semibold sm:grid-cols-2">
        <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={account.name} className={field}/></label>
        <label>Phone<input name="phone" type="tel" autoComplete="tel" maxLength={24} defaultValue={account.phone ?? ""} className={field}/></label>
        <p className="text-sm font-normal text-gallery-copy wrap-anywhere sm:col-span-2">Email address: {account.email}</p>
        <button disabled={busy} className="gallery-button justify-self-start">Save profile</button>
      </form> : <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {[["Full name", account.name], ["Email address", account.email], ["Phone", account.phone || "Not added"]].map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-gallery-secondary">{label}</dt><dd className="mt-1 font-semibold wrap-anywhere">{value}</dd>
        </div>)}
      </dl>}
      {notice("details")}
      {!account.verified && <div id="verification" className="mt-5 scroll-mt-24 border-t border-border pt-4 text-sm">
        <p>Verify your email address to check out or request custom artwork.</p>
        <button disabled={busy} onClick={() => void submit("verification", "/api/auth/verification/request", "POST", { email: account.email }, "Verification link requested.")} className="gallery-link mt-2">Send a new verification link</button>
        {notice("verification")}
      </div>}
    </section>

    <section id="addresses" className={`${card} scroll-mt-24`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl font-semibold">Saved addresses</h2>
        <button type="button" aria-expanded={adding} disabled={busy} onClick={() => setAdding(!adding)} className="gallery-link text-sm">{adding ? "Cancel new address" : "Add an address"}</button>
      </div>
      {addresses.length ? <ul className="mt-3 divide-y divide-border">{addresses.map(address => <li key={address.id} className="flex items-start justify-between gap-4 py-3 text-sm">
        <div className="min-w-0 leading-6 wrap-anywhere">
          <p className="font-semibold">{address.recipientName}{address.isDefault && <span className="ml-2 text-xs font-medium text-gallery-green">Default</span>}</p>
          <p>{[address.building, address.street, address.area, address.town, address.county].filter(Boolean).join(", ")}</p>
          <p className="text-gallery-secondary">{address.phone}</p>
        </div>
        <button disabled={busy} aria-label={`Remove address for ${address.recipientName} in ${address.town}`} onClick={() => void submit("addresses", `/api/account/addresses/${address.id}`, "DELETE", undefined, "Address removed.")} className="gallery-link">Remove</button>
      </li>)}</ul> : <p className="mt-2 text-sm text-gallery-secondary">No saved addresses yet. Add one when you’re ready for delivery.</p>}
      {adding && <form onSubmit={addAddress} aria-label="New delivery address" className="mt-5 grid gap-4 border-t border-border pt-5 text-sm font-semibold sm:grid-cols-2">
        <label>Recipient<input name="recipientName" autoComplete="shipping name" required minLength={2} maxLength={120} className={field}/></label>
        <label>Phone<input name="phone" type="tel" autoComplete="shipping tel" required minLength={7} maxLength={24} className={field}/></label>
        <label>County<input name="county" autoComplete="shipping address-level1" required minLength={2} maxLength={100} className={field}/></label>
        <label>Town / city<input name="town" autoComplete="shipping address-level2" required minLength={2} maxLength={100} className={field}/></label>
        <label>Area / estate<input name="area" maxLength={120} className={field}/></label>
        <label>Street<input name="street" maxLength={160} className={field}/></label>
        <label className="sm:col-span-2">Building<input name="building" maxLength={160} className={field}/></label>
        <label className="sm:col-span-2">Delivery instructions<textarea name="deliveryInstructions" maxLength={500} rows={3} className={field}/></label>
        <label className="flex items-center gap-2 font-normal sm:col-span-2"><input name="isDefault" type="checkbox"/>Set as default address</label>
        <button disabled={busy} className="gallery-button justify-self-start">Save address</button>
      </form>}
      {notice("addresses")}
    </section>
  </>;
}
