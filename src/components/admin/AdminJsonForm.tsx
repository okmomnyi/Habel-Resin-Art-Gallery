"use client";

import { FormEvent, ReactNode, useState } from "react";
import { useRouter } from "next/navigation";

export type FormField = { name: string; label: string; type?: "text" | "number" | "email" | "textarea" | "select" | "checkbox" | "datetime-local"; required?: boolean; options?: { value: string; label: string }[]; defaultValue?: string | number | boolean; placeholder?: string };

export function AdminJsonForm(props: { endpoint: string; method?: "POST" | "PATCH" | "DELETE"; fields: FormField[]; fixedValues?: Record<string, string>; submitLabel: string; className?: string; children?: ReactNode; createdHref?: string }) {
  const router = useRouter(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const formElement = event.currentTarget; const form = new FormData(formElement); const body: Record<string, unknown> = { ...props.fixedValues };
    for (const field of props.fields) {
      if (field.type === "checkbox") { body[field.name] = form.get(field.name) === "on"; continue; }
      const value = String(form.get(field.name) ?? "").trim();
      if (!value && !field.required) continue;
      if (field.type === "number") body[field.name] = Number(value);
      else if (field.type === "datetime-local") body[field.name] = new Date(value).toISOString();
      else body[field.name] = value;
    }
    try {
      const response = await fetch(props.endpoint, { method: props.method ?? "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message ?? "Request failed");
      if (props.createdHref) {
        if (typeof result.data?.id !== "string") throw new Error("The new record could not be identified. Refresh before trying again.");
        router.push(props.createdHref.replace("{id}", encodeURIComponent(result.data.id)));
      } else {
        setMessage(result.message || "Saved successfully."); formElement.reset(); router.refresh();
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Request failed"); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className={props.className ?? "grid gap-4"}>
    {props.fields.map((field) => <label key={field.name} className="grid gap-1.5 text-xs font-medium text-charcoal">
      <span>{field.label}</span>
      {field.type === "textarea" ? <textarea name={field.name} required={field.required} defaultValue={String(field.defaultValue ?? "")} placeholder={field.placeholder} className="min-h-24 border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-sage"/> : field.type === "select" ? <select name={field.name} required={field.required} defaultValue={String(field.defaultValue ?? "")} className="border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-sage"><option value="">Select…</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : field.type === "checkbox" ? <input name={field.name} type="checkbox" required={field.required} defaultChecked={Boolean(field.defaultValue)} className="h-4 w-4 accent-charcoal"/> : <input name={field.name} type={field.type ?? "text"} required={field.required} defaultValue={field.defaultValue === undefined ? undefined : String(field.defaultValue)} placeholder={field.placeholder} className="border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-sage"/>}
    </label>)}
    {props.children}
    <button disabled={busy} className="w-fit bg-charcoal px-5 py-3 text-xs uppercase tracking-[0.12em] text-on-action disabled:opacity-50">{busy ? "Saving…" : props.submitLabel}</button>
    <p role="status" className="min-h-5 text-xs text-muted">{message}</p>
  </form>;
}

export function AdminActionButton(props: { endpoint: string; label: string; body: Record<string, unknown>; method?: "PATCH" | "POST" | "DELETE"; onSuccess?: () => void }) {
  const router = useRouter(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  return <div><button disabled={busy} onClick={async () => { setBusy(true); setMessage(""); try { const response = await fetch(props.endpoint, { method: props.method ?? "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(props.body) }); const result = await response.json(); if (!response.ok) throw new Error(result?.error?.message ?? "Request failed"); setMessage("Saved"); props.onSuccess?.(); router.refresh(); } catch (error) { setMessage(error instanceof Error ? error.message : "Request failed"); } finally { setBusy(false); } }} className="border border-border px-3 py-2 text-[10px] uppercase tracking-[0.12em] hover:border-charcoal">{busy ? "Saving…" : props.label}</button><span role="status" className="ml-2 text-xs text-muted">{message}</span></div>;
}
