"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { BACKDROP } from "@/lib/projects";
import { backdropHeld, registerBackdrop } from "@/lib/backdrop";
import { fillVideoStore, localUrl } from "@/lib/video-store";
import { pageOf } from "@/lib/routes";
import styles from "./backdrop.module.css";

/**
 * De bewegende achtergrond: een kleine, wazige video achter alles. Hij is al bewerkt in het bestand zelf
 * (wazig, omgekeerd en lichter getrokken), dus de browser hoeft niets te vervagen.
 * Hij staat in de layout en blijft dus gewoon doorlopen als je van pagina wisselt.
 */
export function Backdrop() {
  const ref = useRef<HTMLVideoElement>(null);
  const page = pageOf(usePathname());

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // Bij "minder beweging" blijft het eerste beeld staan
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    registerBackdrop(video, !still);
    let cancelled = false;

    // Start de achtergrond pas terwijl er een project open staat? Dan meteen weer stil.
    const onPlay = () => { if (backdropHeld()) video.pause(); };
    video.addEventListener("play", onPlay);

    // Van de schijf als hij daar bewaard is (zie lib/video-store.ts), anders van het internet
    if (!still) {
      localUrl(BACKDROP).then((local) => {
        if (cancelled) return;
        video.src = local || BACKDROP;
        video.play().catch(() => {});
      });
    }
    return () => {
      cancelled = true;
      video.removeEventListener("play", onPlay);
      registerBackdrop(null);
    };
  }, []);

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

  // Op Work zachter: daar spelen je eigen video's, en de kaarten opzij zijn half doorzichtig
  return <video ref={ref} className={styles.backdrop} data-soft={page === "work" || undefined} muted loop playsInline disablePictureInPicture aria-hidden="true" tabIndex={-1} />;
}
