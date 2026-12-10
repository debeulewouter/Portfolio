"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { registerBackdrop } from "@/lib/backdrop";
import { createInk, type InkHandle } from "@/lib/ink-fluid";
import { fillVideoStore } from "@/lib/video-store";
import { pageOf } from "@/lib/routes";
import styles from "./backdrop.module.css";

// Hoe donker de inkt wordt (0 tot 1). Op Work zachter: daar spelen je eigen video's.
const INTENSITY = 0.34;
const INTENSITY_SOFT = 0.18;

/**
 * De bewegende achtergrond: zachte inkt die traag rondwervelt en die je met de muis (of je vinger) kan roeren,
 * met een laagje fijne filmkorrel erover. De inkt rekent zichzelf uit op de grafische kaart (zie lib/ink-fluid.ts):
 * geen video om te downloaden. Alles staat in de layout en loopt dus gewoon door als je van pagina wisselt.
 */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  const ink = useRef<InkHandle | null>(null);
  const page = pageOf(usePathname());
  const soft = page === "work";

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Bij "minder beweging" één stil beeld
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Pas na de eerste tekenbeurt: de pagina zelf gaat voor
    let handle: InkHandle | null = null;
    const id = window.requestAnimationFrame(() => {
      handle = createInk(canvas, { intensity: soft ? INTENSITY_SOFT : INTENSITY, still });
      if (!handle) return;
      ink.current = handle;
      canvas.dataset.ready = "";
      registerBackdrop(handle);
    });

    // Licht of donker thema gewisseld? Dan de kleuren opnieuw lezen.
    const observer = new MutationObserver(() => ink.current?.refreshColors());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent", "class"] });

    return () => {
      window.cancelAnimationFrame(id);
      observer.disconnect();
      registerBackdrop(null);
      handle?.destroy();
      ink.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    ink.current?.setIntensity(soft ? INTENSITY_SOFT : INTENSITY);
  }, [soft]);

  // Video's op de achtergrond bewaren, pas als de pagina zelf helemaal geladen is zodat het niets in de weg zit
  useEffect(() => {
    const fill = () => { fillVideoStore(page === "work"); };
    if (document.readyState === "complete") {
      const timer = window.setTimeout(fill, 1200);
      return () => window.clearTimeout(timer);
    }
    window.addEventListener("load", fill, { once: true });
    return () => window.removeEventListener("load", fill);
  }, [page]);

  return (
    <>
      <canvas ref={ref} className={styles.backdrop} aria-hidden="true" tabIndex={-1} />
      <div className={styles.grain} data-soft={soft || undefined} aria-hidden="true" />
    </>
  );
}
