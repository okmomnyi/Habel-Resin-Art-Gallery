"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { GalleryIcon } from "./GalleryIcon";

export function AppThemeBar() {
  const segment = useSelectedLayoutSegment();
  if (segment === "(storefront)") return null;
  return <div className="bg-masthead text-white"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 xl:px-16">
    <span className="text-sm font-medium">Habel Resin Art Gallery · Kenya</span><ThemeToggle/>
  </div></div>;
}

export function ThemeToggle({ iconOnly = false }: { iconOnly?: boolean }) {
  function toggle() {
    const root = document.documentElement;
    const isDark = root.dataset.theme ? root.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = isDark ? "light" : "dark";
    document.cookie = `gallery-theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    root.dataset.theme = theme;
  }
  return <button type="button" onClick={toggle} className={iconOnly ? "nav-action" : "inline-flex min-h-10 shrink-0 items-center rounded-sm px-2 text-sm font-semibold hover:underline"}>
    <span className="theme-in-light items-center gap-2" title="Dark mode"><GalleryIcon name="moon"/><span className={iconOnly ? "sr-only" : undefined}>Dark mode</span></span>
    <span className="theme-in-dark items-center gap-2" title="Light mode"><GalleryIcon name="sun"/><span className={iconOnly ? "sr-only" : undefined}>Light mode</span></span>
  </button>;
}
