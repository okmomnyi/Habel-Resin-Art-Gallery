"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";

export function useNavigationMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  function closeMenu() { if (menu.current) menu.current.open = false; }

  useEffect(() => {
    function dismissOutside(event: Event) {
      const details = menu.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
    }
    // On touch Safari a blur can have no related target before the link receives its click.
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, []);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && event.currentTarget.open) {
      closeMenu();
      event.currentTarget.querySelector("summary")?.focus();
    }
  }
  return { menu, closeMenu, onMenuKeyDown };
}
