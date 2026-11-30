"use client";

import { usePathname } from "next/navigation";
import { GalleryIcon } from "@/components/GalleryIcon";
import { NavigationLink } from "@/components/NavigationLink";
import { useNavigationMenu } from "@/components/useNavigationMenu";

type Destination = readonly [label: string, href: string];

export function AdminNavigation({ links }: { links: readonly Destination[] }) {
  const pathname = usePathname();
  const { menu, closeMenu, onMenuKeyDown } = useNavigationMenu();
  const active = links.find(([, href]) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`)));
  const destinations = links.map(([label, href]) => <NavigationLink key={href} href={href}
    aria-current={pathname === href ? "page" : active?.[1] === href ? "location" : undefined}
    onNavigate={pathname === href ? closeMenu : undefined}
    className="inline-flex min-h-11 items-center border border-transparent px-3 py-2 text-sm text-muted hover:border-border hover:text-charcoal aria-[current]:bg-mat aria-[current]:font-semibold aria-[current]:text-charcoal md:text-xs md:pointer-fine:min-h-0">
    {label}
  </NavigationLink>);

  return <>
    <details key={pathname} ref={menu} suppressHydrationWarning onKeyDown={onMenuKeyDown} className="relative mt-2 md:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded border border-border px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <GalleryIcon name="menu" className="size-4"/>Menu
        {active && <span className="ml-auto text-xs font-medium text-muted">{active[0]}</span>}
      </summary>
      <div className="absolute inset-x-0 top-full z-60 mt-1 max-h-[min(60dvh,calc(100dvh-10rem))] overflow-y-auto overscroll-contain rounded border border-border bg-surface p-2 shadow-lg">
        <nav aria-label="Administration" className="grid gap-1">{destinations}</nav>
        <NavigationLink href="/" className="mt-1 flex min-h-11 items-center border-t border-border px-3 text-sm text-muted underline underline-offset-4">View storefront</NavigationLink>
      </div>
    </details>
    <nav aria-label="Administration" className="mt-7 hidden flex-col gap-2 md:flex">{destinations}</nav>
  </>;
}
