import type { ReactNode } from "react";
import { SiteHeader } from "@/components/storefront/SiteHeader";
import { SiteFooter } from "@/components/storefront/SiteFooter";
import { CartStateProvider } from "@/components/storefront/CartState";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  return <CartStateProvider><SiteHeader /><main>{children}</main><SiteFooter /></CartStateProvider>;
}
