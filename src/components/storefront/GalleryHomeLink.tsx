"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

type Props = Pick<ComponentProps<"a">, "children" | "className" | "aria-label" | "onClick">;

export function GalleryHomeLink(props: Props) {
  const pathname = usePathname();
  // A native fragment scrolls again even when the current URL already ends in #top.
  return pathname === "/" ? <a href="#top" {...props}/> : <Link href="/#top" {...props}/>;
}
