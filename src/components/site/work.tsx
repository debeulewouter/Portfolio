"use client";

// Work: de projecten als carrousel, op elk scherm.
//
// Het scrollen zelf doet de browser (scroll-snap in de CSS). Dat voelt het meest natuurlijk,
// met je trackpad op een laptop en met je vinger op een telefoon.
//
// De volgorde komt uit lib/projects.tsx (van oud naar nieuw).
// De pagina start op het nieuwste project: oudere staan links ervan.
//
// Verder doet dit bestand:
//   - de kaart in het midden is groot, de buren worden kleiner en vager (dat doet de CSS zelf tijdens het
//     scrollen, zie .card in work.module.css; hier springen we alleen bij als je browser dat nog niet kan);
//   - de bolletjes tonen welke kaart in het midden staat;
//   - de bolletjes, de pijltjestoetsen en het muiswiel schuiven naar een andere kaart;
//   - met de muis kun je de carrousel slepen;
//   - alleen de video van de kaart in het midden speelt: de buren tonen hun eerste beeld. Zo haalt de pagina bij het
//     laden geen films op die je (nog) niet bekijkt.
// Klik je op een project, dan opent de projectpagina (components/site/project-view.tsx).

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, Ref } from "react";
import { ProjectView } from "@/components/site/project-view";
import type { ProjectViewHandle } from "@/components/site/project-view";
import { cardVideoState, isActiveCard, playCardVideo, setActiveCard } from "@/lib/card-videos";
import { projects } from "@/lib/projects";
import type { Project } from "@/lib/projects";
import { localUrl, pickSource } from "@/lib/video-store";
import styles from "./work.module.css";
import { wheelGesture } from "./wheel-gesture";

// Een video van het internet begint pas te laden als er een stuk van de kaart in beeld is (15%), niet bij
// een smal randje. Staat de video al op het toestel, of speelde hij al eens, dan begint hij meteen.
const START_SHARE = 0.15;
const NEWEST = projects.length - 1;

// Zet het nieuwste project in het midden nog voor de browser de pagina tekent. Zonder dit zie je bij het laden
// heel even het oudste project staan. Bij wisselen van pagina (zonder herladen) doet het effect hieronder dit.
const START = `(function(){var g=document.currentScript.previousElementSibling,c=g&&g.children[${NEWEST}];if(c)g.scrollLeft=c.offsetLeft+c.offsetWidth/2-g.clientWidth/2})()`;

const never = () => () => {};

interface Rail {
  centerOn: (index: number) => void;
  scrollToCard: (index: number) => void;
}

export function Work() {
  const grid = useRef<HTMLDivElement>(null);
  const showDot = useRef<ShowDot>(null); // zegt de bolletjes welke kaart in het midden staat
  const rail = useRef<Rail | null>(null);
  const view = useRef<ProjectViewHandle>(null);
  // Alleen in de pagina zoals ze van de server komt: daar voert de browser het scriptje uit voor hij tekent
  const fromServer = useSyncExternalStore(never, () => false, () => true);

  // useLayoutEffect: de carrousel staat op zijn plek voor de browser tekent
  useLayoutEffect(() => {
    const row = grid.current;
    if (!row) return;
    const cards = [...row.children] as HTMLElement[];

    // Kan de browser animaties aan het scrollen koppelen? Dan schaalt de CSS de kaarten,
    // buiten JavaScript om. Dat blijft vloeiend, ook als je heel snel scrolt.
    const cssScales = CSS.supports("animation-timeline: view()");

    let activeIndex = NEWEST;
    let frame = 0;
    // Posities van de kaarten. Die veranderen alleen als het venster van grootte verandert,
    // dus we meten ze één keer in plaats van bij elk beeldje.
    let centers: number[] = [];
    let cardWidth = 0;
    let rowWidth = 0;

    const measure = () => {
      centers = cards.map((card) => card.offsetLeft + card.offsetWidth / 2);
      cardWidth = cards[0]?.offsetWidth ?? 0;
      rowWidth = row.clientWidth;
    };

    // Kaart in het midden zetten, zonder animatie (bij het laden, en als een project sluit)
    const centerOn = (index: number) => {
      activeIndex = Math.max(0, Math.min(index, cards.length - 1));
      row.scrollLeft = centers[activeIndex]! - rowWidth / 2;
      update();
    };

    // Met een vloeiende animatie
    const scrollToCard = (index: number) => {
      cards[Math.max(0, Math.min(index, cards.length - 1))]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    };

    // Alleen de video van de kaart in het midden speelt. Staat er een project open, dan speelt hier niets:
    // de video van dat project speelt in de projectpagina (zie project-view.tsx).
    let playing = -1;
    const syncVideos = () => {
      if (playing === activeIndex) return;
      playing = activeIndex;
      setActiveCard(activeIndex);
      if (document.body.hasAttribute("data-project-open")) return;
      cards.forEach((card, index) => {
        const video = card.querySelector<HTMLVideoElement>("[data-card-media] video");
        if (!video) return;
        if (index === activeIndex && cardVideoState(video).visible) playCardVideo(video);
        else video.pause();
      });
    };

    // Eén Tab-stop voor de hele carrousel: de kaart in het midden. De pijltjes kiezen een andere kaart.
    // Stond de focus op een kaart, dan schuift ze mee naar de nieuwe kaart in het midden.
    const syncFocus = () => {
      cards.forEach((card, index) => {
        const opener = card.querySelector<HTMLElement>("[data-card-open]");
        if (!opener) return;
        opener.tabIndex = index === activeIndex ? 0 : -1;
        if (index === activeIndex && document.activeElement?.hasAttribute("data-card-open") && document.activeElement !== opener) {
          opener.focus({ preventScroll: true });
        }
      });
    };

    // Kaarten schalen en het actieve bolletje kiezen
    function update() {
      frame = 0;
      // Alleen scrollLeft lezen: de rest is al gemeten. Zo hoeft de browser niets opnieuw uit te rekenen.
      const center = row!.scrollLeft + rowWidth / 2;
      let closest = Infinity;
      centers.forEach((cardCenter, index) => {
        const distance = Math.abs(cardCenter - center);
        if (distance < closest) {
          closest = distance;
          activeIndex = index;
        }
      });
      // Oudere browser: dan zetten we hier --focus (zie work.module.css), alleen voor de kaarten rond het midden.
      // 1 is in het midden, 0 is één kaart verder.
      if (!cssScales) {
        for (let index = activeIndex - 3; index <= activeIndex + 3; index++) {
          const card = cards[index];
          if (!card) continue;
          const distance = Math.min(Math.abs(centers[index]! - center) / cardWidth, 1);
          card.style.setProperty("--focus", String(1 - distance));
        }
      }
      showDot.current?.(activeIndex);
      syncFocus();
      syncVideos();
    }

    // Maximaal één update per beeldje van het scherm
    const requestUpdate = () => { if (!frame) frame = requestAnimationFrame(update); };
    const onResize = () => {
      measure();
      centerOn(activeIndex);
    };
    row.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", onResize);

    // Start op het nieuwste project
    measure();
    centerOn(activeIndex);

    // Pijltjestoetsen, behalve als een project open staat (dat heeft zijn eigen toetsen) en behalve in het menu:
    // daar kiezen de pijltjes al een link, en dan mag de carrousel niet ook nog verschuiven.
    const onKey = (event: KeyboardEvent) => {
      if (document.body.hasAttribute("data-project-open") || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if ((event.target as Element | null)?.closest?.("nav, input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") scrollToCard(activeIndex - 1);
      if (event.key === "ArrowRight") scrollToCard(activeIndex + 1);
    };
    document.addEventListener("keydown", onKey);

    // Het muiswiel: één draai (of één veeg omhoog of omlaag op een trackpad) is één kaart verder.
    // Een veeg opzij op een trackpad scrolt de carrousel zelf, zoals altijd.
    const gesture = wheelGesture();
    let wheelBusyUntil = 0;
    const onWheel = (event: WheelEvent) => {
      if (document.body.hasAttribute("data-project-open") || event.ctrlKey) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      // Kan de pagina zelf omlaag scrollen (een heel klein venster), dan laten we het wiel met rust
      if (document.documentElement.scrollHeight > document.documentElement.clientHeight + 1) return;
      if (event.cancelable) event.preventDefault();
      const size = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 32 : 1);
      const direction = Math.sign(event.deltaY);
      gesture.feed(event.timeStamp, size, direction);
      if (performance.now() < wheelBusyUntil) {
        gesture.spend();
        return;
      }
      if (gesture.spent || size < 4) return;
      gesture.spend();
      wheelBusyUntil = performance.now() + 450;
      scrollToCard(activeIndex + direction);
    };
    window.addEventListener("wheel", onWheel, { passive: false });

    // Slepen met de muis. Trackpad en vinger scrollen vanzelf; een muis kan dat niet, dus die mag slepen.
    let dragStartX: number | null = null; // waar de muis begon, null als je niet sleept
    let dragStartScroll = 0;
    let dragStartIndex = 0;
    let dragged = false; // echt gesleept? Dan telt het niet als klik.

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      dragStartX = event.clientX;
      dragStartScroll = row.scrollLeft;
      dragStartIndex = activeIndex;
      dragged = false;
    };

    const endDrag = () => {
      if (dragStartX === null) return;
      const distance = row.scrollLeft - dragStartScroll;
      dragStartX = null;
      if (!dragged) return;
      row.removeAttribute("data-dragging");
      update();
      // De klik die meteen na het loslaten komt, negeren we (zie hieronder). Daarna weer normaal.
      window.setTimeout(() => { dragged = false; }, 0);
      // Een stukje gesleept maar nog op dezelfde kaart? Dan toch naar de buur.
      let target = activeIndex;
      const threshold = cardWidth * 0.15;
      if (target === dragStartIndex && distance > threshold) target += 1;
      if (target === dragStartIndex && distance < -threshold) target -= 1;
      scrollToCard(target);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (dragStartX === null) return;
      // Knop al los zonder dat de browser het meldde (bv. na Ctrl-klik: dan opent het snelmenu)?
      // Dan stopt het slepen hier, anders schuift de carrousel mee met je muis zonder dat je iets indrukt.
      if (!(event.buttons & 1)) {
        endDrag();
        return;
      }
      const distance = event.clientX - dragStartX;
      // Pas vanaf 5 pixels is het slepen, zo blijft een gewone klik een klik
      if (!dragged && Math.abs(distance) > 5) {
        dragged = true;
        row.setAttribute("data-dragging", "");
      }
      if (dragged) row.scrollLeft = dragStartScroll - distance;
    };

    // Na het slepen geen klik, anders opent het project
    const onClickCapture = (event: MouseEvent) => {
      if (dragged) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // Klik je op een project terwijl de kaarten nog binnenkomen? Dan staat alles meteen op zijn plek.
      // Zo vliegt het beeld vanaf de juiste plek en zie je het tijdens de vlucht niet dubbel.
      document.getAnimations()
        .filter((animation) => (animation as CSSAnimation).animationName?.startsWith("piece-"))
        .forEach((animation) => animation.finish());
    };
    // Voorkomt dat de browser een link of beeld als "sleepbaar" oppakt
    const onDragStart = (event: DragEvent) => event.preventDefault();

    row.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    row.addEventListener("click", onClickCapture, true);
    row.addEventListener("dragstart", onDragStart);

    rail.current = { centerOn, scrollToCard };

    return () => {
      cancelAnimationFrame(frame);
      row.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      row.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      row.removeEventListener("click", onClickCapture, true);
      row.removeEventListener("dragstart", onDragStart);
      rail.current = null;
    };
  }, []);

  return (
    <>
      <main className={styles.page}>
        {/* De titel van de pagina: je naam en wat je doet. Op een groot scherm staat dat al in het menu en is deze titel
            onzichtbaar (alleen voor Google en schermlezers); op een gsm rechtop staat hij onder de bolletjes. */}
        <h1 className={`visually-hidden ${styles.name}`}>
          <span>Wouter De Beule</span> <span>Motion designer</span>
        </h1>

        <section ref={grid} className={styles.grid} aria-label="Projects">
          {projects.map((project, index) => (
            <Card key={project.slug} project={project} index={index} first={index === NEWEST} onOpen={() => view.current?.open(index)} />
          ))}
        </section>
        {fromServer ? <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: START }} /> : null}

        <Dots ref={showDot} onPick={(index) => rail.current?.scrollToCard(index)} />
      </main>

      <ProjectView ref={view} projects={projects} onShow={(index) => rail.current?.centerOn(index)} />
    </>
  );
}

type ShowDot = (index: number) => void;
const titles = projects.map((project) => project.title);

/**
 * Onder de carrousel: de bolletjes, één per kaart. Het actieve bolletje wordt een streepje.
 * Ze houden zelf bij welk bolletje actief is: verandert dat tijdens het vegen, dan tekent React alleen
 * de bolletjes opnieuw en niet de hele pagina met alle projecten.
 */
function Dots({ ref, onPick }: { ref: Ref<ShowDot>; onPick: (index: number) => void }) {
  const [active, setActive] = useState(NEWEST);
  useImperativeHandle(ref, () => setActive, []);

  return (
    <div className={styles.dots}>
      {titles.map((title, index) => (
        <button key={title} type="button" className={styles.dot} aria-label={`Go to ${title}`} aria-current={index === active} onClick={() => onPick(index)} />
      ))}
    </div>
  );
}

/** Eén project in de carrousel: de video, daaronder de titel links en het jaar rechts, en het soort project eronder. */
function Card({ project, index, first, onOpen }: { project: Project; index: number; first: boolean; onOpen: () => void }) {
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
    // Voor een schermlezer is de video versiering: de titel eronder zegt al welk project het is
    video.setAttribute("aria-hidden", "true");
    video.tabIndex = -1;
    // Wacht een video op zijn eerste beeld, dan haalt Safari de poster al weg en zie je een leeg vlak. Daarom staat
    // dezelfde poster ook als achtergrond achter de video: die blijft zichtbaar tot het eerste beeld er is.
    // De achtergrond hangt aan de video zelf, dus hij reist mee naar de projectpagina.
    state.restoreStyle = () => { video.style.background = `url("${project.video.poster}") center / cover no-repeat`; };
    state.restoreStyle();
    home.append(video);

    // Een video speelt alleen als je hem ziet, als zijn kaart in het midden staat, en niet achter een open projectpagina.
    // De video die naar een open project verhuisde (het grote beeld) volgt mee: scrol je daar naar het proces,
    // dan pauzeert hij, en scrol je terug naar boven, dan speelt hij weer.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      state.visible = entry.isIntersecting && (state.hasStarted || state.isStored || entry.intersectionRatio >= START_SHARE);
      const inProject = Boolean(video.closest("[data-project-hero]"));
      if (!state.visible) video.pause();
      else if (inProject || (!document.body.hasAttribute("data-project-open") && isActiveCard(index))) playCardVideo(video);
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
  }, [project, index]);

  // Het nieuwste project komt als eerste binnen, stuk voor stuk; de kaarten ernaast volgen (zie work.module.css)
  return (
    <article className={styles.card} data-card="" data-first={first || undefined}>
      <div ref={media} className={`${styles.media} piece`} data-card-media="" style={{ "--poster": `url("${project.video.poster}")` } as CSSProperties} />
      <h2 className={`${styles.title} piece`}>
        {/* De knop bedekt de hele kaart (zie ::after in de CSS): klikken op het beeld opent het project */}
        <button type="button" className={styles.open} data-card-open="" onClick={onOpen}>{project.title}</button>
      </h2>
      <p className={`${styles.year} piece`}>{project.year}</p>
      <p className={`${styles.kind} piece`}>{project.kind}</p>
    </article>
  );
}
