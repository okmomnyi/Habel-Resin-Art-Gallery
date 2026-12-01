"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { GalleryIcon } from "@/components/GalleryIcon";
import { NavigationLink } from "@/components/NavigationLink";

export function InboxBell({ staff = false }: { staff?: boolean }) {
  const pathname = usePathname(), router = useRouter();
  const fallback = staff ? "/admin/notifications" : "/account?section=notifications";
  const [summary, setSummary] = useState<{ unread: number | null; href: string } | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let active: AbortController | undefined;
    let previous: number | null | undefined;
    async function refresh(syncPanel = false) {
      if (document.hidden) return;
      active?.abort();
      const request = active = new AbortController();
      try {
        const response = await fetch("/api/notifications", { cache: "no-store", signal: request.signal });
        if (!response.ok) throw new Error("Unread count unavailable");
        const { data }: { data: { unread: number | null; href: string } } = await response.json();
        if (!request.signal.aborted) {
          setSummary(data); setUnavailable(false);
          const onPanel = pathname === "/admin/notifications" || (pathname === "/account" && new URLSearchParams(location.search).get("section") === "notifications");
          if (syncPanel && onPanel && previous !== undefined && previous !== data.unread) router.refresh();
          previous = data.unread;
        }
      } catch {
        if (!request.signal.aborted) { setSummary(null); setUnavailable(true); }
      }
    }
    void refresh();
    const check = () => void refresh(true), afterAction = () => void refresh();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("inbox-updated", afterAction);
    return () => { active?.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", check); window.removeEventListener("inbox-updated", afterAction); };
  }, [pathname, router]);
  const count = summary?.unread ?? 0;
  const label = unavailable ? "Notifications (unread count unavailable)" : count ? `Notifications (${count} unread)` : "Notifications";
  return <NavigationLink href={summary?.href ?? fallback} prefetch={false} aria-label={label} title={label}
    className={staff ? "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border" : "nav-action"}>
    <GalleryIcon name="bell"/>{count > 0 && <span aria-hidden="true" className="absolute -top-0.5 right-0 min-w-4 rounded-full bg-charcoal px-1 text-center text-[10px] font-semibold leading-4 text-on-action ring-1 ring-border">{count > 99 ? "99+" : count}</span>}
  </NavigationLink>;
}
