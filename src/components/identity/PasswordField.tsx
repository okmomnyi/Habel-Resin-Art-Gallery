"use client";

import { useId, useState } from "react";

type Props = {
  label: string;
  name: "password" | "confirmPassword";
  autoComplete: "current-password" | "new-password";
  minLength: number;
};

export function PasswordField({ label, name, autoComplete, minLength }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide" : "Show";
  return <div className="text-sm font-semibold text-charcoal">
    <label htmlFor={id}>{label}</label>
    <div className="mt-2 flex min-h-12 items-center border border-frame bg-surface">
      <input id={id} name={name} type={visible ? "text" : "password"} required minLength={minLength} maxLength={128}
        autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className="h-12 min-w-0 flex-1 px-3 text-base font-normal"/>
      <button type="button" aria-controls={id} aria-label={`${action} ${name === "confirmPassword" ? "password confirmation" : "password"}`}
        onClick={() => setVisible(value => !value)} className="min-h-11 min-w-14 px-2 text-gallery-green underline-offset-4 hover:underline">{action}</button>
    </div>
  </div>;
}
