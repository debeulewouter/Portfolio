"use client";

// Work: de projecten als carrousel, op elk scherm.
//
// De carrousel is die van Arc: slepen, vegen, de pijltjestoetsen, de bolletjes en de pijlen eronder.
// De volgorde komt uit lib/projects.tsx (van oud naar nieuw) met "Coming soon" als laatste.
// De pagina start op het nieuwste project: oudere staan links ervan, "Coming soon" rechts.
// Klik je op het project in het midden, dan opent de projectpagina (components/site/project-view.tsx).

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Carousel } from "@/components/arc/carousel/carousel";
import { ProjectView } from "@/components/site/project-view";
import type { ProjectViewHandle } from "@/components/site/project-view";
import { cardVideoState, playCardVideo } from "@/lib/card-videos";
import { projects } from "@/lib/projects";
import type { Project } from "@/lib/projects";
import { localUrl, pickSource } from "@/lib/video-store";
import styles from "./work.module.css";

// Een video van het internet begint pas te laden als er een stuk van de kaart in beeld is (15%), niet bij
// een smal randje. Staat de video al op het toestel, of speelde hij al eens, dan begint hij meteen.
const START_SHARE = 0.15;
const NEWEST = projects.length - 1;

export function Work() {
  const [index, setIndex] = useState(NEWEST);
  const view = useRef<ProjectViewHandle>(null);

  // Pijltjestoetsen werken overal op de pagina, ook als de carrousel zelf niet aangeklikt is.
  // Staat een project open, dan heeft dat zijn eigen toetsen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.body.hasAttribute("data-project-open") || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[aria-roledescription='carousel'], input, textarea, [role='dialog']")) return; // dat regelt Arc zelf
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
      if (event.key === "ArrowRight") setIndex((current) => Math.min(projects.length, current + 1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Klik je op een project terwijl de kaarten nog binnenkomen? Dan staat alles meteen op zijn plek.
  // Zo vliegt het beeld vanaf de juiste plek en zie je het tijdens de vlucht niet dubbel.
  const open = (project: number) => {
    document.getAnimations()
      .filter((animation) => (animation as CSSAnimation).animationName?.startsWith("piece-"))
      .forEach((animation) => animation.finish());
    view.current?.open(project);
  };

  const label = (slide: number) => projects[slide]?.title ?? "Coming soon";

  return (
    <>
      <main className={styles.page}>
        {/* De titel van de pagina: onzichtbaar, maar Google en schermlezers weten zo waar deze pagina over gaat */}
        <h1 className="visually-hidden">Work by Wouter De Beule</h1>

        <Carousel className={`${styles.carousel} piece`} label="Projects" index={index} onIndexChange={setIndex} slideSize="var(--card-width)" slideLabel={label}>
          {projects.map((project, i) => <Card key={project.slug} project={project} onOpen={() => open(i)} />)}
          <div key="soon" className={styles.card}>
            <div className={`${styles.media} ${styles.soon}`}>More soon</div>
            <h2 className={`${styles.title} ${styles.muted}`}>Coming soon</h2>
          </div>
        </Carousel>
      </main>

      <ProjectView ref={view} projects={projects} onShow={setIndex} />
    </>
  );
}

/** Eén project in de carrousel: de video, daaronder de titel links en het jaar rechts, en het soort project eronder. */
function Card({ project, onOpen }: { project: Project; onOpen: () => void }) {
  const media = useRef<HTMLDivElement>(null);

  // De video maken we zelf en niet via React: hij verhuist naar de projectpagina en terug, en React mag hem
  // onderweg niet kwijtraken. Hij laadt pas als hij begint te spelen (preload="none").
  useEffect(() => {
    const home = media.current;
    if (!home) return;
    const video = document.createElement("video");
    const state = cardVideoState(video);
    let cancelled = false;

    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "none", poster: project.video.poster, width: project.video.width, height: project.video.height });
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.disablePictureInPicture = true;
    // Wacht een video op zijn eerste beeld, dan haalt Safari de poster al weg en zie je een leeg vlak. Daarom staat
    // dezelfde poster ook als achtergrond achter de video: die blijft zichtbaar tot het eerste beeld er is.
    // De achtergrond hangt aan de video zelf, dus hij reist mee naar de projectpagina.
    state.restoreStyle = () => { video.style.background = `url("${project.video.poster}") center / cover no-repeat`; };
    state.restoreStyle();
    home.append(video);

    // Een video speelt alleen als je hem ziet, en niet achter een open projectpagina.
    // De video die naar een open project verhuisde (het grote beeld) volgt mee: scrol je daar naar het proces,
    // dan pauzeert hij, en scrol je terug naar boven, dan speelt hij weer.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      state.visible = entry.isIntersecting && (state.hasStarted || state.isStored || entry.intersectionRatio >= START_SHARE);
      if (!state.visible) video.pause();
      else if (!document.body.hasAttribute("data-project-open") || video.closest("[data-project-hero]")) playCardVideo(video);
    }, { threshold: [0, START_SHARE] });

    // Welk bestand past bij dit toestel, en staat het al op het toestel? Zo ja, dan speelt de video van de schijf
    // en is er geen laadtijd. Bij "minder beweging" op je toestel blijft alleen de poster staan.
    const url = pickSource(project.video);
    localUrl(url).then((local) => {
      if (cancelled) return;
      video.src = local || url;
      state.isStored = Boolean(local);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) watcher.observe(video);
    });

    return () => {
      cancelled = true;
      watcher.disconnect();
      video.pause();
      video.remove();
    };
  }, [project]);

  return (
    <article className={styles.card}>
      <div ref={media} className={styles.media} data-card-media="" style={{ "--poster": `url("${project.video.poster}")` } as CSSProperties} />
      <h2 className={styles.title}>
        {/* De knop bedekt de hele kaart (zie ::after in de CSS): klikken op het beeld opent het project */}
        <button type="button" className={styles.open} data-card-open="" onClick={onOpen}>{project.title}</button>
      </h2>
      <p className={styles.year}>{project.year}</p>
      <p className={styles.kind}>{project.kind}</p>
    </article>
  );
}
