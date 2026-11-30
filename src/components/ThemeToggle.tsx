"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { GalleryIcon } from "./GalleryIcon";
import { rememberTheme } from "@/lib/cookie-preferences";
import { BrandMark } from "./BrandMark";
import { brandName } from "@/lib/brand";

export function AppThemeBar() {
  const segment = useSelectedLayoutSegment();
  if (segment === "(storefront)") return null;
  return <div className="bg-masthead text-white"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 xl:px-16">
    <span className="flex items-center gap-2 text-sm font-medium"><BrandMark className="size-6"/>{brandName} · Kenya</span><ThemeToggle/>
  </div></div>;
}

export function ThemeToggle({ iconOnly = false }: { iconOnly?: boolean }) {
  function toggle() {
    const root = document.documentElement;
    const isDark = root.dataset.theme ? root.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = isDark ? "light" : "dark";
    root.dataset.theme = theme;
    rememberTheme(theme);
  }
  return <button type="button" onClick={toggle} className={iconOnly ? "nav-action" : "inline-flex min-h-10 shrink-0 items-center rounded-sm px-2 text-sm font-semibold hover:underline"}>
    <span className="theme-in-light items-center gap-2" title="Dark mode"><GalleryIcon name="moon"/><span className={iconOnly ? "sr-only" : undefined}>Dark mode</span></span>
    <span className="theme-in-dark items-center gap-2" title="Light mode"><GalleryIcon name="sun"/><span className={iconOnly ? "sr-only" : undefined}>Light mode</span></span>
  </button>;
}
