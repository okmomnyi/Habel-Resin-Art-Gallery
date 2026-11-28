"use client";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const isDark = root.dataset.theme ? root.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = isDark ? "light" : "dark";
    document.cookie = `gallery-theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    root.dataset.theme = theme;
  }
  return <button type="button" onClick={toggle} className="inline-flex min-h-10 shrink-0 items-center rounded-sm px-2 text-sm font-semibold hover:underline">
    <span className="theme-in-light"><span aria-hidden="true">☾ &nbsp;</span>Dark mode</span>
    <span className="theme-in-dark"><span aria-hidden="true">☀ &nbsp;</span>Light mode</span>
  </button>;
}
