"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { fillVideoStore } from "@/lib/video-store";
import { pageOf } from "@/lib/routes";

/**
 * Bewaart de video's op de achtergrond op het toestel (zie lib/video-store.ts), pas als de pagina zelf helemaal
 * geladen is zodat het niets in de weg zit. Staat in de layout en loopt dus gewoon door als je van pagina wisselt.
 */
export function VideoStoreFiller() {
  const page = pageOf(usePathname());

  useEffect(() => {
    const fill = () => { fillVideoStore(page === "work"); };
    if (document.readyState === "complete") {
      const timer = window.setTimeout(fill, 1200);
      return () => window.clearTimeout(timer);
    }
    window.addEventListener("load", fill, { once: true });
    return () => window.removeEventListener("load", fill);
  }, [page]);

  return null;
}
