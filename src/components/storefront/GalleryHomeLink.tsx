"use client";

import { NavigationLink } from "@/components/NavigationLink";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

type Props = Pick<ComponentProps<"a">, "children" | "className" | "aria-label" | "onClick">;

export function GalleryHomeLink(props: Props) {
  const pathname = usePathname();
  // A native fragment scrolls again even when the current URL already ends in #top.
  return pathname === "/" ? <a href="#top" {...props}/> : <NavigationLink href="/#top" {...props}/>;
}
