"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function PendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? <span role="status" className="nav-pending"><span className="sr-only">Opening page…</span></span> : null;
}

export function NavigationLink({ children, className = "", ...props }: ComponentProps<typeof Link>) {
  return <Link {...props} className={`relative ${className}`}>{children}<PendingIndicator/></Link>;
}
