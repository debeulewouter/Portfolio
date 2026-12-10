"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { registerBackdrop } from "@/lib/backdrop";
import { createAurora, type BackdropHandle } from "@/lib/aurora";
import { fillVideoStore } from "@/lib/video-store";
import { pageOf } from "@/lib/routes";
import styles from "./backdrop.module.css";

// Hoe sterk de kleur is (0 tot 1). Op Work zachter: daar spelen je eigen video's.
const INTENSITY = 0.45;
const INTENSITY_SOFT = 0.25;

// De vijf kleuren van de aurora, van de ene band naar de volgende: blauw, paars, koraal, perzik, mint
const COLORS = ["#6c8dff", "#b07cff", "#ff8a7a", "#ffc58a", "#5ccfc4"].map((hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
);

/**
 * De bewegende achtergrond: zachte kleurbanden die traag golven (een aurora) en rond de muis of je vinger wat
 * meebuigen, met een laagje fijne filmkorrel erover. Alles wordt op de grafische kaart getekend (zie lib/aurora.ts):
 * geen video om te downloaden. Alles staat in de layout en loopt dus gewoon door als je van pagina wisselt.
 */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  const aurora = useRef<BackdropHandle | null>(null);
  const page = pageOf(usePathname());
  const soft = page === "work";

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Bij "minder beweging" één stil beeld
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Pas na de eerste tekenbeurt: de pagina zelf gaat voor
    let handle: BackdropHandle | null = null;
    const id = window.requestAnimationFrame(() => {
      handle = createAurora(canvas, { intensity: soft ? INTENSITY_SOFT : INTENSITY, still, colors: COLORS });
      if (!handle) return;
      aurora.current = handle;
      canvas.dataset.ready = "";
      registerBackdrop(handle);
    });

    return () => {
      window.cancelAnimationFrame(id);
      registerBackdrop(null);
      handle?.destroy();
      aurora.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    aurora.current?.setIntensity(soft ? INTENSITY_SOFT : INTENSITY);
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
