"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

export function PaymentStatusRefresh() {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    if (pending) return;
    function refresh() { if (!document.hidden) start(() => router.refresh()); }
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [router, pending]);
  return <p className="mt-3 text-xs text-muted">This page checks your order automatically. It will not send another payment prompt.</p>;
}
