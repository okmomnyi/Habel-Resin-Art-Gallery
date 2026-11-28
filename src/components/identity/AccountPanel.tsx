"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Account = { id: string; name: string; email: string; phone: string | null; emailVerifiedAt: string | null };
type Address = {
  id: string; recipientName: string; phone: string; county: string; town: string; area: string | null;
  street: string | null; building: string | null; deliveryInstructions: string | null; isDefault: boolean;
};

export function AccountPanel({ account, initialAddresses }: { account: Account; initialAddresses: Address[] }) {
  const router = useRouter();
  const [profile, setProfile] = useState(account);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await submit("/api/account/profile", "PATCH", { name: form.get("name"), phone: form.get("phone") }, (data) => {
      setProfile({ ...profile, ...(data as Pick<Account, "name" | "phone">) });
    });
  }

  async function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = Object.fromEntries(form.entries());
    (payload as Record<string, unknown>).isDefault = form.get("isDefault") === "on";
    await submit("/api/account/addresses", "POST", payload, (data) => {
      setAddresses((current) => (data as Address).isDefault ? [data as Address, ...current.map((address) => ({ ...address, isDefault: false }))] : [...current, data as Address]);
      formElement.reset();
    });
  }

  async function deleteAddress(id: string) {
    await submit(`/api/account/addresses/${id}`, "DELETE", undefined, () => setAddresses((current) => current.filter((address) => address.id !== id)));
  }

  async function submit(url: string, method: string, body: unknown, onSuccess: (data: unknown) => void) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json() as { data?: unknown; message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(result.error?.message || "Could not save your changes.");
      onSuccess(result.data);
      setMessage(result.message || "Your changes have been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await submit("/api/auth/logout", "POST", undefined, () => router.replace("/"));
  }

  async function resendVerification() {
    await submit("/api/auth/verification/request", "POST", { email: profile.email }, () => undefined);
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
      <section>
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Your profile</p><h1 className="mt-3 font-serif text-4xl">Account</h1></div><button onClick={signOut} className="text-xs underline underline-offset-4">Sign out</button></div>
        {!profile.emailVerifiedAt && <div className="mt-6 border border-border bg-surface p-4 text-sm"><p>Your email is not verified. Checkout remains unavailable until it is.</p><button disabled={busy} onClick={resendVerification} className="mt-3 text-xs underline underline-offset-4">Send a new verification link</button></div>}
        <form onSubmit={saveProfile} className="mt-7 space-y-4 border border-border bg-surface p-6">
          <label className="block text-xs">Full name<input name="name" required minLength={2} maxLength={100} defaultValue={profile.name} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">Email address<input value={profile.email} readOnly className="mt-2 h-11 w-full border border-border bg-ivory px-3 text-sm"/></label>
          <label className="block text-xs">Phone<input name="phone" type="tel" maxLength={24} defaultValue={profile.phone || ""} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <button disabled={busy} className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">Save profile</button>
        </form>
      </section>
      <section>
        <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Delivery details</p><h2 className="mt-3 font-serif text-3xl">Saved addresses</h2>
        <div className="mt-6 space-y-3">{addresses.length === 0 && <p className="text-sm text-muted">No saved addresses yet.</p>}{addresses.map((address) => <article key={address.id} className="flex justify-between gap-5 border border-border bg-surface p-5"><div className="text-sm leading-6"><p className="font-medium">{address.recipientName}{address.isDefault && <span className="ml-2 text-[10px] uppercase tracking-wider text-sage">Default</span>}</p><p className="text-muted">{address.town}, {address.county}</p><p className="text-muted">{address.phone}</p>{address.area && <p className="text-muted">{address.area}</p>}</div><button disabled={busy} onClick={() => void deleteAddress(address.id)} className="self-start text-xs underline underline-offset-4">Remove</button></article>)}</div>
        <form onSubmit={addAddress} className="mt-8 grid gap-4 border border-border bg-surface p-6 sm:grid-cols-2">
          <h3 className="font-serif text-2xl sm:col-span-2">Add an address</h3>
          <label className="block text-xs">Recipient<input name="recipientName" required minLength={2} maxLength={120} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">Phone<input name="phone" required minLength={7} maxLength={24} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">County<input name="county" required minLength={2} maxLength={100} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">Town / city<input name="town" required minLength={2} maxLength={100} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">Area / estate<input name="area" maxLength={120} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs">Street<input name="street" maxLength={160} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs sm:col-span-2">Building<input name="building" maxLength={160} className="mt-2 h-11 w-full border border-border px-3 text-sm"/></label>
          <label className="block text-xs sm:col-span-2">Delivery instructions<textarea name="deliveryInstructions" maxLength={500} rows={3} className="mt-2 w-full border border-border p-3 text-sm"/></label>
          <label className="flex items-center gap-2 text-xs sm:col-span-2"><input name="isDefault" type="checkbox"/>Set as default address</label>
          <button disabled={busy} className="bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50 sm:col-span-2">Save address</button>
        </form>
      </section>
      {(message || error) && <p role={error ? "alert" : "status"} className={`lg:col-span-2 text-sm ${error ? "text-status-error" : "text-sage"}`}>{error || message}</p>}
    </div>
  );
}
