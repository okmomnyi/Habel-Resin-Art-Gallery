import type { ReactNode } from "react";

const shapes = {
  home: <><path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/></>,
  shop: <><path d="m4 9 2-5h12l2 5v2a3 3 0 0 1-4 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-4-2z"/><path d="M5 14v6h14v-6"/></>,
  collection: <><rect x="7" y="7" width="13" height="13" rx="2"/><path d="M16 4H5a1 1 0 0 0-1 1v11m6 0 3-3 4 4"/><circle cx="16" cy="11" r="1"/></>,
  brush: <><path d="m10 14 8-10a2 2 0 0 1 3 3l-10 8"/><path d="M11 18c-1 3-5 3-8 2 2-1 2-2 2-4a3 3 0 0 1 6 2Z"/></>,
  story: <><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
  bell: <><path d="M5 16c2-2 2-4 2-7a5 5 0 0 1 10 0c0 3 0 5 2 7l1 1H4zM10 20a2.3 2.3 0 0 0 4 0"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  filter: <><path d="M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></>,
  account: <><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21v-2a7.5 6 0 0 1 15 0v2"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M20.5 13.2A8.6 8.6 0 0 1 10.8 3.5a8.6 8.6 0 1 0 9.7 9.7Z"/>,
  cart: <><path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18"/>,
  previous: <path d="m15 5-7 7 7 7"/>,
  next: <path d="m9 5 7 7-7 7"/>,
  pause: <path d="M9 5v14m6-14v14"/>,
  play: <path d="m8 5 11 7-11 7z"/>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/></>,
  delivery: <><path d="M3 17V5h11v12m0-8h4l3 4v4h-2m-11 0h6m-11 0h1"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></>,
} satisfies Record<string, ReactNode>;

export type GalleryIconName = keyof typeof shapes;

export function GalleryIcon({ name, className = "size-5" }: { name: GalleryIconName; className?: string }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>{shapes[name]}</svg>;
}
