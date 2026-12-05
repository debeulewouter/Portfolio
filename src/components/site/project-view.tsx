"use client";

// Projectpagina op de Work pagina.
//
// Klik je op een project, dan groeit het beeld uit de carrousel uit tot een eigen pagina: groot beeld met daarnaast
// de titel, je verhaal en de info, en eronder het proces als gestapelde stappen. Na de laatste stap volgt het
// volgende project en een link naar Contact. Sluit je (kruisje of Esc), dan krimpt het beeld terug naar zijn kaart.
// Een open project heeft een eigen adres (debeulewouter.com/#pyro): zo kun je één project doorsturen.
//
// De inhoud komt uit lib/projects.tsx en wordt door React getekend. Het bewegen zelf (het beeld dat vliegt, de video
// die groot wordt, het stapelen en vastklikken van de stappen) meet de pagina en verplaatst de ene video van de
// kaart: dat gebeurt in het grote useEffect hieronder, rechtstreeks op de elementen.

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { CSSProperties, Ref } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowRight, Maximize, Pause, Play, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/arc/button/button";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import { holdBackdrop } from "@/lib/backdrop";
import { cardVideoState } from "@/lib/card-videos";
import type { Project, ProjectStep } from "@/lib/projects";
import styles from "./project-view.module.css";
import { wheelGesture } from "./wheel-gesture";

export interface ProjectViewHandle {
  open: (index: number) => void;
}

interface ProjectViewProps {
  projects: Project[];
  /** De carrousel zet dit project in het midden (bij vooruit en terug in de browser). */
  onShow: (index: number) => void;
  ref?: Ref<ProjectViewHandle>;
}

const STEP_BREATH = 16; // op een gsm: minstens zoveel wit onder het project en rond een processtap, in pixels
const CUE_ROOM = 40; // op een gsm: zoveel plaats houdt het project onderaan vrij voor "Process" (de wijzer naar het proces)
const MIN_FIT = 0.75; // kleiner dan dit schaalt een blok nooit mee: daaronder worden de letters te klein
// Naast elkaar (computer, liggende tablet en gsm): zo groot mag de tekst zijn, van groot naar klein. Past de tekst
// niet naast het beeld, dan gaat ze een trapje omlaag. Kleiner dan het laatste trapje wordt ze nooit.
const TYPE_LEVELS = [1, 0.95, 0.9, 0.85, 0.8];
// Een liggende gsm begint een paar trapjes lager: daar is naast het beeld weinig plaats, en zo is de tekst
// bij elk project even groot in plaats van bij het ene project kleiner dan bij het andere.
const TYPE_START_LOW = 0.9;
// Naast elkaar mag de tekst zoveel keer hoger zijn dan het beeld. Het beeld krimpt pas als de tekst nog hoger is:
// het project draait om de film, dus die krijgt de ruimte.
const TEXT_ROOM = 1.12;

// Op een gsm en een staande tablet staan beeld en tekst onder elkaar.
// Liggend (laag scherm) staan ze naast elkaar, zoals op de computer.
const PHONE = "(max-width: 768px) and (not ((max-height: 560px) and (orientation: landscape))), (max-width: 1200px) and (orientation: portrait)";
const LOW_LANDSCAPE = "(max-height: 560px) and (orientation: landscape)";

type Rect = { left: number; top: number; width: number; height: number };

interface Engine {
  open: (index: number, addHistory?: boolean) => void;
  requestClose: () => void;
  switchTo: (index: number) => void;
  toProcess: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  togglePlay: () => void;
  seek: (part: number) => void;
  fullscreen: () => void;
  setSound: (on: boolean) => void;
  setVolume: (level: number) => void;
}

/** 75 seconden als "1:15" */
const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

// Zette je het geluid aan in de grote weergave, dan start de volgende video die je groot zet ook met geluid.
// Standaard is hij stil: niemand schrikt in een vergadering of op de trein.
let soundChosen = false;

export function ProjectView({ projects, onShow, ref }: ProjectViewProps) {
  const [current, setCurrent] = useState(0);
  const [opened, setOpened] = useState(0); // telt elke keer openen: zo komt de tekst telkens opnieuw binnen
  const [sound, setSoundState] = useState(false);
  const [volume, setVolumeState] = useState(100);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState({ now: 0, total: 0 });

  const viewRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const processRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef<HTMLInputElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const onShowRef = useRef(onShow);
  const projectsRef = useRef(projects);

  useEffect(() => {
    onShowRef.current = onShow;
    projectsRef.current = projects;
  });

  useImperativeHandle(ref, () => ({ open: (index: number) => engineRef.current?.open(index) }), []);

  useEffect(() => {
    const view = viewRef.current!, page = pageRef.current!, bar = barRef.current!, intro = introRef.current!;
    const hero = heroRef.current!, process = processRef.current!, stage = stageRef.current!, zoomLayer = zoomRef.current!;
    const content = () => contentRef.current!; // wordt bij elke keer openen opnieuw getekend
    const root = document.documentElement;

    const phone = window.matchMedia(PHONE);
    const lowLandscape = window.matchMedia(LOW_LANDSCAPE);
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // De beweging komt uit de tokens van Arc (foundation.css): dezelfde veer als de rest van de site.
    const token = (name: string) => getComputedStyle(root).getPropertyValue(name).trim();
    // In de live versie is de CSS verkleind en staat 360ms er als .36s: beide schrijfwijzen lezen.
    const ms = (name: string, fallback: number) => {
      const value = token(name);
      const amount = parseFloat(value);
      if (!Number.isFinite(amount)) return fallback;
      return value.endsWith("ms") ? amount : amount * 1000;
    };
    const FLIGHT = ms("--duration-spring", 440); // zo lang vliegt het beeld tussen de kaart en de projectpagina
    const SETTLE = ms("--duration-considered", 360); // terugkrimpen gaat sneller dan groeien
    const STANDARD = token("--ease-standard") || "cubic-bezier(.22,1,.36,1)";
    // Niet elke browser kent een veer als curve (linear()): dan de gewone curve van Arc
    const SPRING = CSS.supports("transition-timing-function", token("--ease-spring") || "none") ? token("--ease-spring") : STANDARD;

    const cardMedia = (index: number) => document.querySelectorAll<HTMLElement>("[data-card-media]")[index] ?? null;
    const cardOpener = (index: number) => document.querySelectorAll<HTMLElement>("[data-card-open]")[index] ?? null;
    const behind = () => [...document.querySelectorAll<HTMLElement>(".site-header, main")];
    const flag = (element: HTMLElement, name: string, on: boolean) => element.toggleAttribute(`data-${name}`, on);
    const isOpen = () => view.hasAttribute("data-open");
    const isZoomed = () => view.hasAttribute("data-zoomed");
    const radius = () => parseFloat(getComputedStyle(hero).borderTopLeftRadius) || 0;

    let currentProject = 0; // welk project open staat
    let landHero: (() => void) | null = null; // zet een vliegend beeld op zijn plek (zie flyHero)
    let closingWithControl = false;
    let zoomAnimation: Animation | null = null;
    let fitFrame = 0;
    let type = 1; // het trapje van de tekst (zie TYPE_LEVELS): hetzelfde voor het project en al zijn stappen
    let restStep = 0; // de stap waarop de pagina het laatst stilstond (0 = het project zelf)

    // Zet stukken van de pagina uit (of weer aan): je kunt er dan niet op klikken en komt er met de Tab toets niet op
    const setInert = (elements: HTMLElement[], inert: boolean) => elements.forEach((element) => { element.inert = inert; });

    const keepPlaying = (video: HTMLVideoElement) => { if (!lessMotion) video.play().catch(() => {}); };


    // ---------- De pagina vullen ----------

    function fill(index: number) {
      const project = projectsRef.current[index]!;
      // React tekent titel, verhaal, info en proces meteen, zodat we daarna kunnen meten
      flushSync(() => {
        setCurrent(index);
        setOpened((count) => count + 1);
      });
      // Het vak krijgt de vorm van de video, zo snijden we niets weg
      const ratio = project.video.width / project.video.height;
      intro.style.setProperty("--hero-ratio", String(ratio));
      flag(intro, "wide", ratio > 1.2);
      page.scrollTop = 0;
      restStep = 0;
      flag(view, "scrolled", false);
    }


    // ---------- Animaties ----------

    // Het beeld vliegt van de ene plek naar de andere. De video vliegt zelf mee en blijft spelen: er is maar één video
    // per kaart, die verhuist van de kaart naar het project en terug. Zo staat hij nooit stil.
    //
    // Twee lagen die alleen schalen, zodat de grafische kaart de hele vlucht kan doen, los van de pagina:
    //   - de ghost is de rechthoek die je ziet en snijdt af wat erbuiten valt;
    //   - het beeld zit erin en heeft de maat van het grote beeld. Het schaalt in de andere richting terug,
    //     zodat het beeld samen nooit uitgerekt wordt en de rechthoek altijd helemaal vult.
    //
    // media is het beeld in de carrousel. Dat verbergen we tijdens de vlucht, anders zie je het beeld twee keer.
    // home is waar de video na de landing woont: het grote beeld of de kaart.
    function flyHero(from: Rect, to: Rect, media: HTMLElement, video: HTMLVideoElement | null, home: HTMLElement, opening: boolean) {
      // De lagen krijgen de maat van het grote beeld: alleen daar staat het hele beeld in.
      const big = opening ? to : from;
      const corner = radius();

      const ghost = document.createElement("div");
      ghost.className = styles.ghost!;
      Object.assign(ghost.style, { top: `${big.top}px`, left: `${big.left}px`, width: `${big.width}px`, height: `${big.height}px` });
      const image = document.createElement("div");
      image.className = styles.ghostImage!;
      ghost.append(image);
      document.body.append(ghost);
      if (video) {
        image.append(video); // verhuizen pauzeert een video, dus meteen weer starten
        keepPlaying(video);
      }
      // Met opacity en niet met visibility: Safari tekent een video die start terwijl hij verborgen is, daarna maar half.
      hero.style.opacity = "0";
      media.style.opacity = "0";

      // De vlucht in 30 kleine stukjes: de zichtbare rechthoek gaat in een rechte lijn van de ene plek naar de andere,
      // en op elk stukje vult het beeld die rechthoek precies. De hoeken blijven even rond, hoe de rechthoek ook schaalt.
      const mix = (a: number, b: number, part: number) => a + (b - a) * part;
      const ghostSteps: Keyframe[] = [];
      const imageSteps: Keyframe[] = [];
      for (let k = 0; k <= 30; k++) {
        const left = mix(from.left, to.left, k / 30);
        const top = mix(from.top, to.top, k / 30);
        const scaleX = mix(from.width, to.width, k / 30) / big.width;
        const scaleY = mix(from.height, to.height, k / 30) / big.height;
        // Zo groot dat de rechthoek helemaal gevuld is. Onderweg een haar groter (niet te zien):
        // Safari rekent de twee lagen net iets anders uit, en dan zie je anders soms een lege rand.
        const cover = Math.max(scaleX, scaleY) * (k === 0 || k === 30 ? 1 : 1.006);

        ghostSteps.push({
          transform: `translate(${left - big.left}px, ${top - big.top}px) scale(${scaleX}, ${scaleY})`,
          borderRadius: `${corner / scaleX}px / ${corner / scaleY}px`,
        });
        imageSteps.push({ transform: `scale(${cover / scaleX}, ${cover / scaleY})` });
      }

      const timing: KeyframeAnimationOptions = { duration: opening ? FLIGHT : SETTLE, easing: opening ? SPRING : STANDARD, fill: "forwards" };
      const flight = ghost.animate(ghostSteps, timing);
      const parts = [flight, image.animate(imageSteps, timing)];
      // Een kaart opzij is vervaagd: het beeld wordt tijdens de vlucht vol, niet in één klap
      const card = media.closest<HTMLElement>("[data-card]");
      if (opening && card) parts.push(ghost.animate({ opacity: [getComputedStyle(card).opacity, "1"] }, timing));
      // Allemaal op exact hetzelfde moment starten: lopen de twee lagen uit de pas, dan zie je een lege rand
      const startTime = document.timeline.currentTime;
      parts.forEach((part) => { part.startTime = startTime; });

      // Geland (of onderbroken door een nieuwe klik): de video naar zijn plek, de lagen weg
      landHero = () => {
        flight.onfinish = null;
        flight.cancel(); // een onderbroken vlucht mag niet later alsnog landen
        if (video) {
          home.append(video);
          keepPlaying(video);
        }
        ghost.remove();
        hero.style.opacity = "";
        media.style.opacity = "";
        landHero = null;
      };
      flight.onfinish = landHero;
    }


    // ---------- De tekst laten passen ----------

    // Naast elkaar (computer, liggende gsm): de tekst mag nooit hoger zijn dan het beeld, en de pagina scrolt niet.
    // Past hij niet, dan maken we het BEELD kleiner, nooit de tekst: kleine tekst is slecht leesbaar.
    // Onder elkaar (gsm rechtop, staande tablet): het beeld staat over de volle breedte. Daar schaalt het hele blok mee.
    //
    // Het proces staat onder het project, buiten het eerste scherm. Meten doen we dus alleen het eerste scherm:
    // de hoogte onder de rij met het kruisje, min de witruimte onderaan.
    const firstScreen = () => page.clientHeight - bar.offsetHeight - parseFloat(getComputedStyle(page).paddingBottom);
    const pageFits = () => Math.max(hero.offsetHeight, content().offsetHeight) <= firstScreen() + 1;
    // De tekst mag een fractie hoger zijn dan het beeld (TEXT_ROOM): liever dat dan een kleiner beeld
    const textFits = () => pageFits() && content().offsetHeight <= hero.offsetHeight * TEXT_ROOM + 1;
    // Hoe hoog beeld en tekst van het project samen zijn (gsm rechtop en staande tablet: onder elkaar)
    const introHeight = () => content().offsetTop + content().offsetHeight - hero.offsetTop;

    // 100svh is de schermhoogte met alle balken van de browser zichtbaar: het kleinste stuk dat je zeker ziet.
    const svhProbe = document.createElement("div");
    svhProbe.style.cssText = "position: fixed; top: 0; left: 0; width: 0; height: 100svh; visibility: hidden; pointer-events: none;";
    document.body.append(svhProbe);

    // Hoeveel van de projectpagina je echt ziet. Op de computer is dat gewoon de pagina zelf.
    function visibleHeight() {
      if (!phone.matches && !lowLandscape.matches) return page.clientHeight;
      const viewport = window.visualViewport;
      const seen = viewport && viewport.scale === 1 ? viewport.height : Infinity; // ingezoomd met twee vingers telt niet
      return Math.min(page.clientHeight, svhProbe.offsetHeight || Infinity, seen);
    }

    // Laat een blok als geheel meeschalen (--fit in de CSS: beeld, letters en witruimte samen) tot fits() klopt.
    // Alles schaalt evenredig, dus de eerste gok klopt bijna altijd; door afronding van letters kan het een fractie
    // schelen, dan gaat het in kleine stapjes verder omlaag. Kleiner dan MIN_FIT wordt een blok nooit.
    function fitBlock(element: HTMLElement, wanted: number, fits: () => boolean) {
      let fit = Math.max(MIN_FIT, Math.min(1, wanted));
      element.style.setProperty("--fit", fit.toFixed(3));
      for (let tries = 0; tries < 10 && fit > MIN_FIT && !fits(); tries++) {
        fit = Math.max(MIN_FIT, fit - 0.01);
        element.style.setProperty("--fit", fit.toFixed(3));
      }
    }

    // Zoek het grootste beeld tussen smallest en 100% waarbij fits() klopt: van groot naar klein proberen.
    // Kleiner dan 60% maken we het beeld nooit. Geeft terug of het gelukt is.
    function shrinkHero(fits: () => boolean, smallest = 0.6) {
      for (let scale = 0.98; scale >= smallest - 0.001; scale -= 0.02) {
        intro.style.setProperty("--hero-scale", scale.toFixed(2));
        if (fits()) return true;
      }
      return false;
    }

    // Het trapje van de tekst (--type in de CSS): geldt voor het project en voor zijn stappen, zodat de letters
    // overal even groot zijn.
    function setType(level: number) {
      type = level;
      if (level === 1) view.style.removeProperty("--type");
      else view.style.setProperty("--type", String(level));
    }

    // Naast elkaar: de tekst is nooit hoger dan het beeld. Eerst proberen we het met de gewone tekst en een iets
    // kleiner beeld (tot 80%). Lukt dat niet, dan gaat de tekst een trapje omlaag en proberen we opnieuw:
    // een beeld dat nog verder krimpt wordt alleen maar lager, en dan past de tekst er nog minder naast.
    function fitIntro() {
      const levels = TYPE_LEVELS.filter((level) => level <= type);
      for (const level of levels) {
        setType(level);
        intro.style.setProperty("--hero-scale", "1");
        if (textFits() || shrinkHero(textFits, level === levels[levels.length - 1] ? 0.6 : 0.9)) return;
      }
      // Lukt "niet hoger dan het beeld" ook met de kleinste tekst niet (een heel laag scherm), dan is niet scrollen
      // genoeg: beeld en tekst staan dan samen in het midden. Lukt ook dat niet (de allerkleinste schermen), dan
      // scrolt de pagina een klein beetje: liever dat dan nog kleinere tekst.
      intro.style.setProperty("--hero-scale", "1");
      if (!pageFits() && !shrinkHero(pageFits)) intro.style.setProperty("--hero-scale", "0.6");
    }

    function fitText() {
      intro.style.setProperty("--hero-scale", "1");
      intro.style.removeProperty("--fit");
      intro.style.minHeight = "";
      setType(lowLandscape.matches ? TYPE_START_LOW : 1);
      if (phone.matches) {
        // Gsm rechtop en staande tablet: het project vult minstens het hele eerste scherm, zodat je eerst alleen
        // het project ziet. Het proces begint pas als je scrolt.
        const room = visibleHeight() - bar.offsetHeight;
        // Past het project niet op het eerste scherm (het vierkante beeld van Pyro is hoog, of het scherm is klein),
        // dan schaalt het hele blok mee, net zoveel als nodig: zo zie je altijd alles meteen, zo groot als het kan.
        // Onderaan blijft plaats voor "Process", de wijzer naar het proces.
        const below = STEP_BREATH + (process.hidden ? 0 : CUE_ROOM);
        const height = introHeight();
        if (height + below > room) fitBlock(intro, (room - below) / height, () => introHeight() + below <= room);
        intro.style.minHeight = `${room}px`;
        pinProcess();
        return;
      }
      intro.style.minHeight = `${firstScreen()}px`;

      // Een project zonder proces scrolt niet. Tijdens het meten dan ook geen scrollbalk: die neemt breedte in
      // en zou de tekst anders laten afbreken. Met een proces scrolt de pagina altijd, dus meten we zoals ze is.
      if (process.hidden) page.style.overflowY = "hidden";
      fitIntro();
      const before = type;
      pinProcess(); // pas na het passen: het project bepaalt waar het proces begint
      // Hadden de stappen kleinere tekst nodig dan het project? Dan krijgt het project dezelfde tekst,
      // en mag zijn beeld misschien weer groter.
      if (type < before) {
        fitIntro();
        pinProcess();
      }
      page.style.overflowY = "";
    }

    const onResize = () => {
      const zoomVideo = zoomLayer.querySelector("video");
      if (zoomVideo && isZoomed()) placeZoomVideo(zoomVideo);
      if (!isOpen() || fitFrame) return;
      fitFrame = requestAnimationFrame(() => {
        fitFrame = 0;
        // Het scherm verandert (venster versleept, gsm gekanteld, een balk van de browser die in- of uitklapt):
        // alles wordt opnieuw gemeten, maar je blijft op de stap waar je stond in plaats van terug bovenaan te belanden.
        const before = page.scrollTop;
        const step = snapPoints.length > 0 ? restStep : -1;
        fitText();
        // Klikte de pagina niet vast (of nu niet meer), dan gewoon dezelfde plek of de stap die daar het dichtst bij ligt
        const top = snapPoints.length === 0 ? before : snapPoints[step >= 0 ? step : nearestSnap(before)];
        if (top !== undefined && Math.abs(page.scrollTop - top) > 1) page.scrollTo({ top, behavior: "instant" });
      });
    };
    window.addEventListener("resize", onResize);


    // ---------- Openen en sluiten ----------

    // Waar het beeld van een kaart staat als die kaart in het midden van de carrousel staat (op volle grootte).
    // Vlak na het sluiten is de kaart soms nog verkleind: de carrousel schaalt de kaarten tijdens het scrollen.
    function restingRect(media: HTMLElement): Rect {
      const card = media.closest<HTMLElement>("[data-card]");
      const mediaRect = media.getBoundingClientRect();
      if (!card) return mediaRect;
      const cardRect = card.getBoundingClientRect();
      const scale = cardRect.width / card.offsetWidth || 1;
      const centerX = cardRect.left + cardRect.width / 2;
      const centerY = cardRect.top + cardRect.height / 2;
      return {
        left: centerX + (mediaRect.left - centerX) / scale,
        top: centerY + (mediaRect.top - centerY) / scale,
        width: mediaRect.width / scale,
        height: mediaRect.height / scale,
      };
    }

    function open(index: number, addHistory = true) {
      const media = cardMedia(index);
      if (!media) return;
      // Vliegt het beeld nog (heel snel open en weer dicht)? Dan eerst op zijn plek zetten.
      landHero?.();

      currentProject = index;
      fill(index);
      fitText();

      const from = media.getBoundingClientRect();
      const video = media.querySelector("video");
      // De andere video's hoeven niet te spelen achter de projectpagina
      document.querySelectorAll<HTMLVideoElement>("[data-card-media] video").forEach((other) => { if (other !== video) other.pause(); });
      flag(view, "instant", false);
      flag(view, "open", true);
      holdBackdrop(true);
      document.body.toggleAttribute("data-project-open", true);
      setInert(behind(), true);
      // Een stap in de geschiedenis van de browser: zo sluit de terugknop het project. Het project krijgt een eigen
      // adres (#pyro), zodat je het kunt doorsturen of bewaren.
      if (addHistory) history.pushState({ project: true, projectIndex: index }, "", `#${projectsRef.current[index]!.slug}`);
      // De focus gaat naar het project zelf, niet naar het kruisje: zo scrolt de spatiebalk door het proces,
      // en de Tab toets komt eerst op het kruisje.
      view.focus({ preventScroll: true });

      if (lessMotion) {
        if (video) hero.append(video);
        return;
      }
      flyHero(from, hero.getBoundingClientRect(), media, video, hero, true);
    }

    // Naar een ander project terwijl er al een open staat (de knop na de laatste stap): de pagina vervaagt even,
    // de video van het vorige project gaat terug naar zijn kaart en die van het nieuwe komt in het grote beeld.
    function switchTo(index: number) {
      if (!isOpen() || index === currentProject || !projectsRef.current[index]) return;
      const swap = () => {
        if (isZoomed()) zoomOut();
        zoomAnimation?.finish();
        landHero?.();
        const previous = hero.querySelector("video");
        const previousMedia = cardMedia(currentProject);
        if (previous && previousMedia) {
          previous.pause();
          previousMedia.append(previous);
        }
        currentProject = index;
        fill(index);
        fitText();
        const video = cardMedia(index)?.querySelector("video");
        if (video) {
          hero.append(video);
          keepPlaying(video);
        }
        // De carrousel erachter staat dan al op dit project, voor als je straks sluit
        onShowRef.current(index);
        history.replaceState({ project: true, projectIndex: index }, "", `#${projectsRef.current[index]!.slug}`);
        view.focus({ preventScroll: true });
      };
      if (lessMotion) return swap();
      page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SETTLE / 2, easing: STANDARD }).onfinish = () => {
        swap();
        page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SETTLE, easing: STANDARD });
      };
    }

    // wentBack: je ging terug met de terugknop van de browser, of veegde terug op je gsm.
    // Dan is het project meteen weg, zonder animatie: bij het vegen toont de browser zelf al de vorige pagina,
    // en een tweede animatie erachteraan ziet eruit als een hapering.
    function close(wentBack = false) {
      landHero?.();
      // Staat de video nog groot, of krimpt hij nog terug? Dan staat hij meteen weer in het project.
      if (isZoomed()) zoomOut();
      zoomAnimation?.finish();

      const heroRect = hero.getBoundingClientRect();
      const video = hero.querySelector("video");
      const media = cardMedia(currentProject);

      flag(view, "instant", wentBack);
      flag(view, "open", false);
      holdBackdrop(false);
      document.body.toggleAttribute("data-project-open", false);
      setInert(behind(), false);
      // De carrousel zet het project dat open stond in het midden
      onShowRef.current(currentProject);
      cardOpener(currentProject)?.focus({ preventScroll: true });

      if (!media) return;
      // Staat het grote beeld nog (deels) in beeld? Dan krimpt het terug naar zijn kaart.
      // Ben je ver naar beneden gescrold, dan verdwijnt de pagina gewoon.
      if (!lessMotion && !wentBack && heroRect.bottom > 0) {
        flyHero(heroRect, restingRect(media), media, video, media, false);
      } else if (video) {
        media.append(video);
        keepPlaying(video);
      }
      // De andere video's blijven stil: in de carrousel speelt alleen de kaart in het midden, en dat is dit project
    }

    function requestClose() {
      if (closingWithControl) return;
      if (!history.state?.project) {
        close();
        // Zonder stap in de geschiedenis: het adres van het project (#pyro) gaat er gewoon af
        if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
        return;
      }
      // Wacht op popstate, zodat een snelle nieuwe klik geen extra stap in de geschiedenis maakt.
      closingWithControl = true;
      history.back();
    }

    // Terug sluit het project. Vooruit opent hetzelfde project zonder een nieuwe stap toe te voegen.
    const onPopState = (event: PopStateEvent) => {
      const wentBack = !closingWithControl;
      closingWithControl = false;
      const index = event.state?.projectIndex;
      if (event.state?.project && Number.isInteger(index) && projectsRef.current[index]) {
        if (isOpen()) {
          if (currentProject === index) return;
          close(true);
        }
        // De carrousel staat misschien op een ander project: eerst dit project in het midden, dan openen
        onShowRef.current(index);
        requestAnimationFrame(() => requestAnimationFrame(() => open(index, false)));
      } else if (isOpen()) {
        close(wentBack);
      }
    };
    window.addEventListener("popstate", onPopState);

    // Kom je binnen op het adres van een project (een doorgestuurde link, of herladen terwijl een project open stond),
    // dan opent dat project. Bij een doorgestuurde link komt er eerst een stap zonder project in de geschiedenis,
    // zodat de terugknop het project sluit in plaats van de site te verlaten.
    const linked = projectsRef.current.findIndex((project) => `#${project.slug}` === location.hash);
    let linkedFrame = 0;
    if (linked >= 0) {
      const reopening = Boolean(history.state?.project);
      if (!reopening) history.replaceState(null, "", location.pathname + location.search);
      onShowRef.current(linked);
      linkedFrame = requestAnimationFrame(() => {
        linkedFrame = requestAnimationFrame(() => open(linked, !reopening));
      });
    } else if (history.state?.project) {
      history.replaceState(null, "", location.pathname + location.search);
    }


    // ---------- Video groot bekijken ----------

    // Klik op de video in het project: hij groeit tot hij het scherm vult (helemaal zichtbaar, niet bijgesneden)
    // en de rest van de pagina vervaagt. Klik nog eens (of Esc) en hij krimpt terug.
    // De echte video verhuist naar een laag boven de pagina, zodat hij gewoon verder speelt.

    // De grote maat: zo groot mogelijk op het scherm, met wat witruimte rond, in de vorm van de video.
    // Op een gsm (rechtop of liggend) bijna tot aan de rand: daar telt elke pixel.
    function zoomRect(video: HTMLVideoElement): Rect {
      const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
      const space = window.innerWidth <= 768 || window.innerHeight <= 560 ? 8 : 3 * rem;
      const ratio = (video.videoWidth || video.width) / (video.videoHeight || video.height);
      const width = Math.min(window.innerWidth - 2 * space, (window.innerHeight - 2 * space) * ratio);
      const height = width / ratio;
      return { left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2, width, height };
    }

    function placeZoomVideo(video: HTMLVideoElement) {
      const big = zoomRect(video);
      Object.assign(video.style, { left: `${big.left}px`, top: `${big.top}px`, width: `${big.width}px`, height: `${big.height}px` });
      // De bediening (afspelen, tijdlijn, geluid) en het kruisje staan langs de video. Is er onder en boven de video
      // plaats genoeg, dan staan ze ernaast in het donker op de lichte achtergrond; anders liggen ze in wit over de video.
      view.style.setProperty("--zoom-left", `${big.left}px`);
      view.style.setProperty("--zoom-top", `${big.top}px`);
      view.style.setProperty("--zoom-right", `${window.innerWidth - big.left - big.width}px`);
      view.style.setProperty("--zoom-bottom", `${window.innerHeight - big.top - big.height}px`);
      const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
      flag(view, "controls-outside", big.top >= 3.25 * rem);
      return big;
    }

    // Transform en bijsnijden waarmee de grote video er precies uitziet als het kleine beeld in het project
    function heroLook(big: Rect, small: Rect): Keyframe {
      const scale = Math.max(small.width / big.width, small.height / big.height);
      const clipX = (big.width - small.width / scale) / 2;
      const clipY = (big.height - small.height / scale) / 2;
      return {
        transform: `translate(${small.left + small.width / 2 - big.left - (scale * big.width) / 2}px, ${small.top + small.height / 2 - big.top - (scale * big.height) / 2}px) scale(${scale})`,
        clipPath: `inset(${clipY}px ${clipX}px round ${radius() / scale}px)`,
      };
    }
    const fullLook = (): Keyframe => ({ transform: "none", clipPath: `inset(0px 0px round ${radius()}px)` });

    // Heeft de video een geluidsspoor? Elke browser vertelt dat op zijn eigen manier.
    function hasAudio(video: HTMLVideoElement) {
      const media = video as HTMLVideoElement & { audioTracks?: { length: number }; mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number };
      if (media.audioTracks) return media.audioTracks.length > 0; // Safari
      if (media.mozHasAudio !== undefined) return media.mozHasAudio; // Firefox
      return (media.webkitAudioDecodedByteCount ?? 0) > 0; // Chrome
    }

    // Geluid aan of uit. Geluid kan alleen in de grote weergave; terug in het project is hij altijd stil.
    // Het schuifje volgt mee: staat het geluid uit, dan staat het schuifje helemaal links.
    // chosen: jij koos het met de knop of het schuifje. Dat onthouden we voor de volgende keer.
    function setSound(on: boolean, chosen = true) {
      const video = zoomLayer.querySelector("video");
      if (video) {
        if (on && video.volume === 0) video.volume = 1; // aanzetten met het volume op nul zou niets doen
        video.muted = !on;
      }
      if (chosen && isZoomed()) soundChosen = on;
      setSoundState(on);
      setVolumeState(on && video ? Math.round(video.volume * 100) : 0);
    }

    // ---------- Afspelen in de grote weergave ----------

    // De tijdlijn volgt de video vloeiend (elk beeldje), de tijd ernaast vier keer per seconde
    let progressFrame = 0;
    const showProgress = () => {
      const video = zoomLayer.querySelector("video");
      const input = progressRef.current;
      if (video && input && video.duration) {
        const part = video.currentTime / video.duration;
        input.value = String(Math.round(part * 1000));
        input.style.setProperty("--progress", String(part));
      }
      progressFrame = isZoomed() ? requestAnimationFrame(showProgress) : 0;
    };
    const onTime = (event: Event) => {
      const video = event.target as HTMLVideoElement;
      setTime({ now: video.currentTime, total: video.duration || 0 });
    };
    const onPlayState = (event: Event) => setPlaying(!(event.target as HTMLVideoElement).paused);
    const watchVideo = (video: HTMLVideoElement, on: boolean) => {
      const method = on ? "addEventListener" : "removeEventListener";
      video[method]("timeupdate", onTime);
      video[method]("durationchange", onTime);
      video[method]("play", onPlayState);
      video[method]("pause", onPlayState);
    };

    function togglePlay() {
      const video = zoomLayer.querySelector("video");
      if (!video) return;
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    }

    function seek(part: number) {
      const video = zoomLayer.querySelector("video");
      if (!video || !video.duration) return;
      video.currentTime = Math.max(0, Math.min(1, part)) * video.duration;
    }

    // Volledig scherm, alleen op een aanraakscherm (zie de CSS): op een gsm is de grote weergave niet groter dan het
    // scherm breed is, en draai je je gsm, dan vult de video het hele scherm met de bediening van je toestel.
    function fullscreen() {
      const video = zoomLayer.querySelector("video") as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
      if (!video) return;
      if (video.requestFullscreen) {
        video.controls = true;
        video.requestFullscreen().catch(() => { video.controls = false; });
      } else video.webkitEnterFullscreen?.();
    }
    const onFullscreenChange = () => {
      if (document.fullscreenElement) return;
      const video = zoomLayer.querySelector("video");
      if (video) video.controls = false;
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);

    // Schuiven regelt hoe luid de video is. Helemaal naar links = geluid uit.
    function setVolume(level: number) {
      const video = zoomLayer.querySelector("video");
      if (video && level > 0) video.volume = Math.min(1, level / 100);
      setSound(level > 0);
    }

    function zoomIn() {
      const video = hero.querySelector("video");
      if (!video || isZoomed()) return;
      zoomAnimation?.finish();

      const small = hero.getBoundingClientRect();
      zoomLayer.hidden = false;
      zoomLayer.append(video); // verhuizen pauzeert een video, dus meteen weer starten
      // Groot bekijk je de hele film: hij begint van voren, niet ergens halverwege de lus van de kaart.
      if (video.currentTime > 0.5) video.currentTime = 0;
      // Groot = stil, tenzij je eerder zelf het geluid aanzette. Weigert een browser het geluid toch, dan speelt de
      // video stil verder en kun je de knop gebruiken.
      flag(view, "zoomed", true);
      setSound(soundChosen, false);
      video.play().catch(() => {
        if (!isZoomed() || video.parentElement !== zoomLayer) return;
        setSound(false, false);
        video.play().catch(() => {});
      });
      watchVideo(video, true);
      setPlaying(true);
      setTime({ now: video.currentTime, total: video.duration || 0 });
      const big = placeZoomVideo(video);
      // Het paneel alleen bij een video die geluid heeft. Sommige browsers weten dat pas als de video speelt.
      const checkSound = () => flag(view, "has-sound", hasAudio(video));
      checkSound();
      video.addEventListener("timeupdate", checkSound, { once: true });
      // De pagina (met het kruisje erin) is nu vervaagd: dan kom je er met de Tab toets ook niet meer op
      setInert([page], true);
      zoomLayer.focus({ preventScroll: true });
      cancelAnimationFrame(progressFrame);
      progressFrame = requestAnimationFrame(showProgress);

      if (lessMotion) return;
      zoomAnimation = video.animate([heroLook(big, small), fullLook()], { duration: FLIGHT, easing: SPRING });
    }

    function zoomOut() {
      if (!isZoomed()) return;
      const video = zoomLayer.querySelector("video");
      zoomAnimation?.finish();
      setSound(false, false);
      flag(view, "zoomed", false);
      setInert([page], false);
      cancelAnimationFrame(progressFrame);
      if (video) watchVideo(video, false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (!video) {
        zoomLayer.hidden = true;
        return;
      }
      if (lessMotion) video.pause();

      const putBack = () => {
        zoomAnimation = null;
        video.getAnimations().forEach((animation) => animation.cancel());
        video.removeAttribute("style");
        cardVideoState(video).restoreStyle?.();
        hero.append(video);
        keepPlaying(video);
        zoomLayer.hidden = true;
        if (isOpen()) hero.focus({ preventScroll: true });
      };
      if (lessMotion) return putBack();

      const big = zoomRect(video);
      zoomAnimation = video.animate([fullLook(), heroLook(big, hero.getBoundingClientRect())], { duration: SETTLE, easing: STANDARD, fill: "forwards" });
      zoomAnimation.onfinish = putBack;
    }

    // Klik op de video: pauzeren of verder spelen. Klik ernaast: terug naar het project.
    const onZoomClick = (event: MouseEvent) => {
      if ((event.target as HTMLElement).tagName === "VIDEO") togglePlay();
      else zoomOut();
    };
    zoomLayer.addEventListener("click", onZoomClick);


    // ---------- Proces: gestapeld ----------

    // Op elk scherm blijft elke stap even staan en schuift de volgende eroverheen (dat doet de browser zelf).
    // Hier zetten we alleen de maten: net onder de rij met het kruisje, en zo hoog als het scherm eronder.
    // Met minder beweging, of als een stap niet op het scherm past (een kleine gsm met een hoog beeld),
    // staan de stappen gewoon onder elkaar: liever dat dan tekst die onder de volgende stap verdwijnt.

    const stepsOf = () => [...stage.querySelectorAll<HTMLElement>("[data-step]")];

    // Hoe hoog beeld en tekst van een stap samen zijn
    function stepHeight(step: HTMLElement) {
      const parts = [...step.children].map((part) => part.getBoundingClientRect());
      return Math.max(...parts.map((part) => part.bottom)) - Math.min(...parts.map((part) => part.top));
    }

    // Scrollen per scherm. Staan de stappen gestapeld, dan klikt de pagina vast op het project en op elke stap.
    // De browser doet het scrollen zelf; hier zetten we alleen onzichtbare ankers op de plaatsen waar de pagina
    // moet stilstaan. De stappen zelf zijn sticky en verschuiven tijdens het scrollen: daarom vaste ankers ernaast.
    let snapPoints: number[] = []; // waar de pagina mag stilstaan (scrollTop): het project en elke stap

    function placeSnaps(steps: HTMLElement[]) {
      process.querySelectorAll(`.${styles.snap}`).forEach((snap) => snap.remove());
      process.style.removeProperty("--stack-end");
      snapPoints = [];
      // Alleen als ook het project zelf op het scherm past: anders zou je de onderkant ervan niet kunnen lezen
      const snapping = steps.length > 0 && bar.offsetHeight + intro.offsetHeight <= page.clientHeight + 1;
      flag(page, "snapping", snapping);
      if (steps.length > 0) {
        // De pagina eindigt precies bij de laatste stap. Zonder dit kun je nog een stukje verder scrollen
        // (de witruimte onderaan de pagina) en schuift de laatste stap hoger dan de andere.
        const pageBottom = parseFloat(getComputedStyle(page).paddingBottom) || 0;
        const stageHeight = visibleHeight() - bar.offsetHeight;
        const below = page.clientHeight - bar.offsetHeight - stageHeight; // ligt er een balk van de browser over de pagina, dan zoveel
        process.style.setProperty("--stack-end", `${below - pageBottom}px`);
      }
      if (!snapping) return;
      page.style.setProperty("--snap-top", `${bar.offsetHeight}px`);
      // Waar de bovenkant van het scherm moet staan zodat een stap precies onder de rij met het kruisje ligt,
      // gemeten vanaf de bovenkant van het proces
      let top = stage.getBoundingClientRect().top - process.getBoundingClientRect().top - bar.offsetHeight;
      const processTop = process.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
      snapPoints.push(0);
      steps.forEach((step) => {
        const snap = document.createElement("span");
        snap.className = styles.snap!;
        snap.style.top = `${top}px`;
        process.append(snap);
        snapPoints.push(processTop + top);
        top += step.offsetHeight;
      });
    }

    // Met het muiswiel, een trackpad of het toetsenbord: één beweging is één stap. De browser klikt zelf wel vast na
    // een veeg op een aanraakscherm, maar één tik van een muiswiel is te klein en zou terugveren. Daarom scrollen we
    // hier zelf naar de volgende of vorige stap.
    let snapIndex = 0; // de stap waar we staan of naartoe gaan
    let snapBusyUntil = 0; // tot dan loopt de beweging nog: verdere wielbewegingen tellen niet
    const gesture = wheelGesture(); // houdt bij welke wielbewegingen samen één veeg zijn

    function nearestSnap(here = page.scrollTop) {
      let best = 0;
      snapPoints.forEach((point, index) => {
        if (Math.abs(point - here) < Math.abs(snapPoints[best]! - here)) best = index;
      });
      return best;
    }

    function stepSnap(direction: number) {
      const now = performance.now();
      if (now >= snapBusyUntil) snapIndex = nearestSnap();
      const next = Math.max(0, Math.min(snapPoints.length - 1, snapIndex + direction));
      if (next === snapIndex) return;
      snapIndex = next;
      snapBusyUntil = now + 650;
      page.scrollTo({ top: snapPoints[next], behavior: "smooth" });
    }

    // Een veeg op een trackpad of Magic Mouse is voor de browser één geheel, en alleen bij haar eerste beweging kan
    // de pagina zeggen "deze veeg scrol ik zelf". Zegt de pagina dat niet, dan scrolt de browser de hele veeg zelf,
    // met het uitrollen erbij, en luistert hij voor de rest van die veeg niet meer naar ons.
    // Die eerste beweging is maar één of twee pixels en gaat geregeld precies schuin (evenveel opzij als omlaag).
    // Daarom beslissen we per veeg, bij haar eerste beweging: alleen een veeg die zijwaarts begint (twee vingers
    // opzij = terug in de browser) laten we aan de browser. Elke andere veeg is van ons, en blijft dat tot ze stopt.
    let wheelOurs = false; // scrollen wij de veeg die nu loopt?
    let wheelLast = -Infinity; // wanneer de vorige wielbeweging gebeurde

    const onWheel = (event: WheelEvent) => {
      if (!page.hasAttribute("data-snapping") || event.ctrlKey || snapPoints.length === 0) return; // ctrl + wiel = inzoomen
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const started = event.timeStamp - wheelLast > 150; // na een pauze begint een nieuwe veeg
      wheelLast = event.timeStamp;
      if (started) wheelOurs = !sideways;
      // Begon de veeg zijwaarts maar gaat ze nu omlaag of omhoog, en mogen we ze nog overnemen? Dan is ze van ons.
      else if (!wheelOurs && !sideways && event.cancelable) wheelOurs = true;
      // Een veeg die de browser zelf scrolt, sturen wij niet ook nog. Twee die tegelijk scrollen, dat gaf een sprong
      // van twee stappen en een pagina die terugveerde.
      if (!wheelOurs || !event.cancelable) return;
      event.preventDefault();
      if (sideways || !event.deltaY) return; // een beweging opzij midden in onze veeg: tegenhouden, maar ze telt niet mee
      const size = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 32 : 1); // sommige muizen tellen in regels
      const direction = Math.sign(event.deltaY);
      // Eén veeg is één stap, hoe lang ze ook uitrolt. De tijd van de beweging zelf telt, niet het moment waarop
      // de pagina ze verwerkt: hapert de pagina even, dan zit er anders een pauze in een veeg die gewoon doorliep.
      gesture.feed(event.timeStamp, size, direction);
      if (performance.now() < snapBusyUntil) {
        gesture.spend(); // de pagina beweegt nog: deze veeg hoort bij die stap
        return;
      }
      if (gesture.spent || size < 4) return;
      gesture.spend();
      stepSnap(direction);
    };
    page.addEventListener("wheel", onWheel, { passive: false });

    function pinProcess() {
      const steps = stepsOf();
      process.style.removeProperty("--fit");
      const stack = !lessMotion && steps.length > 0 && !process.hidden;
      flag(process, "stack", stack);
      const stageHeight = visibleHeight() - bar.offsetHeight;
      if (stack) {
        process.style.setProperty("--stage-top", `${bar.offsetHeight}px`);
        // Elke stap vult het hele scherm onder de rij met het kruisje (de CSS houdt wit rond het beeld)
        process.style.setProperty("--stage-height", `${stageHeight}px`);
      }
      // Naast elkaar (computer, liggende tablet en gsm): ook bij een stap is de tekst nooit hoger dan het beeld.
      // Is ze dat bij één stap wel, dan gaat de tekst van het hele project een trapje omlaag.
      if (!phone.matches) {
        const textFits = () => steps.every((step) => {
          const image = step.querySelector("img");
          const text = step.lastElementChild as HTMLElement | null;
          return !image || !text || text.offsetHeight <= image.offsetHeight + 1;
        });
        for (const level of TYPE_LEVELS) {
          if (level > type) continue;
          setType(level);
          if (textFits()) break;
        }
      }
      if (!stack) {
        placeSnaps([]);
        return;
      }
      // Gsm rechtop en staande tablet (beeld boven de tekst): is een stap te hoog voor het scherm (het vierkante beeld
      // van Pyro op een kleine gsm), dan schalen alle stappen van dit project samen mee, net zoveel als de hoogste
      // stap nodig heeft. Zo stapelt elk project en horen de stappen bij elkaar.
      if (phone.matches) {
        const tallest = () => Math.max(...steps.map(stepHeight));
        const height = tallest();
        if (height + 2 * STEP_BREATH > stageHeight) {
          fitBlock(process, (stageHeight - 2 * STEP_BREATH) / height, () => tallest() + 2 * STEP_BREATH <= stageHeight);
        }
      }
      // Past elke stap (beeld en tekst samen) nu op het scherm? Zo niet, dan niet stapelen:
      // de stappen staan dan gewoon onder elkaar en je scrolt erdoor, zodat er nooit tekst onder het scherm verdwijnt.
      const fits = steps.every((step) => Math.max(stepHeight(step), step.offsetHeight) <= stageHeight + 1);
      if (!fits) {
        flag(process, "stack", false);
        process.style.removeProperty("--fit");
      }
      placeSnaps(fits ? steps : []);
    }

    // Scrol je naar het proces, dan krijgt de rij met het kruisje een achtergrond:
    // zo schuiven de beelden eronderdoor en staat het kruisje nooit over een beeld.
    const onScroll = () => {
      const scrolled = page.scrollTop > 0;
      flag(view, "scrolled", scrolled);
      // Onthouden op welke stap de pagina stilstaat (zie onResize). Niet terwijl het scherm net van formaat
      // veranderde: dan kloppen de plaatsen nog niet.
      if (!fitFrame && snapPoints.length > 0) {
        const step = nearestSnap();
        if (Math.abs(snapPoints[step]! - page.scrollTop) < 2) restStep = step;
      }
    };
    page.addEventListener("scroll", onScroll, { passive: true });


    // ---------- Naar het proces ----------

    // "Process" onderaan het project: één klik (of tik) en je staat bij de eerste stap
    function toProcess() {
      if (process.hidden) return;
      if (page.hasAttribute("data-snapping") && snapPoints.length > 1) {
        snapIndex = 1;
        snapBusyUntil = performance.now() + 650;
        page.scrollTo({ top: snapPoints[1], behavior: lessMotion ? "instant" : "smooth" });
        return;
      }
      const top = process.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - bar.offsetHeight;
      page.scrollTo({ top, behavior: lessMotion ? "instant" : "smooth" });
    }


    // ---------- Klikken en toetsen ----------

    const onHeroKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        zoomIn();
      }
    };
    hero.addEventListener("click", zoomIn);
    hero.addEventListener("keydown", onHeroKey);

    // Esc: eerst de grote video terug, nog eens Esc sluit het project
    const onKey = (event: KeyboardEvent) => {
      if (!isOpen()) return;
      if (event.key === "Escape") {
        if (isZoomed()) zoomOut();
        else requestClose();
        return;
      }
      const target = event.target as HTMLElement | null;
      // Een knop, link of schuifje met de focus doet met spatie, Enter en pijltjes zijn eigen ding
      if (target?.closest("button, a, input")) return;
      // In de grote weergave: spatie pauzeert of speelt, pijltjes links en rechts springen 5 seconden
      if (isZoomed()) {
        const video = zoomLayer.querySelector("video");
        if (event.key === " ") {
          event.preventDefault();
          togglePlay();
        } else if (video && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
          event.preventDefault();
          video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + (event.key === "ArrowLeft" ? -5 : 5)));
        }
        return;
      }
      // Pijltjes, Page Up/Down en spatie: één stap verder of terug.
      // Op het grote beeld betekent spatie iets anders (de video groot zetten).
      if (!page.hasAttribute("data-snapping") || target === hero) return;
      // Home en End: naar het project zelf of naar de laatste stap, in elke browser hetzelfde
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        snapIndex = event.key === "Home" ? 0 : snapPoints.length - 1;
        snapBusyUntil = performance.now() + 650;
        page.scrollTo({ top: snapPoints[snapIndex], behavior: "smooth" });
        return;
      }
      const down = ["ArrowDown", "PageDown"].includes(event.key) || (event.key === " " && !event.shiftKey);
      const up = ["ArrowUp", "PageUp"].includes(event.key) || (event.key === " " && event.shiftKey);
      if (!down && !up) return;
      event.preventDefault();
      stepSnap(down ? 1 : -1);
    };
    document.addEventListener("keydown", onKey);

    engineRef.current = { open, requestClose, switchTo, toProcess, zoomIn, zoomOut, togglePlay, seek, fullscreen, setSound, setVolume };

    return () => {
      // De pagina verdwijnt (je gaat naar Me of Contact): alles terug op zijn plek
      cancelAnimationFrame(linkedFrame);
      cancelAnimationFrame(progressFrame);
      landHero?.();
      if (isOpen()) {
        const video = hero.querySelector("video") ?? zoomLayer.querySelector("video");
        const media = cardMedia(currentProject);
        if (video && media) {
          video.removeAttribute("style");
          media.append(video);
        }
        flag(view, "open", false);
        flag(view, "zoomed", false);
        holdBackdrop(false);
        document.body.toggleAttribute("data-project-open", false);
        setInert(behind(), false);
      }
      cancelAnimationFrame(fitFrame);
      svhProbe.remove();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("popstate", onPopState);
      page.removeEventListener("wheel", onWheel);
      page.removeEventListener("scroll", onScroll);
      hero.removeEventListener("click", zoomIn);
      hero.removeEventListener("keydown", onHeroKey);
      zoomLayer.removeEventListener("click", onZoomClick);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKey);
      engineRef.current = null;
    };
  }, []);

  const project = projects[current]!;
  const next = projects[(current + 1) % projects.length]!;
  return (
    <div ref={viewRef} className={styles.project} role="dialog" aria-modal="true" aria-label={project.title} tabIndex={-1}>
      {/* De grote weergave: de video zelf (in .zoom, onderaan), daaronder de bediening en rechtsboven een kruisje.
          Wit over de video als er rond de video geen plaats is (gsm liggend), anders donker ernaast. */}
      <div className={styles.controls}>
        <button type="button" className={styles.control} aria-label={playing ? "Pause" : "Play"} onClick={() => engineRef.current?.togglePlay()}>
          {playing ? <Pause aria-hidden="true" strokeWidth={1.75} /> : <Play aria-hidden="true" strokeWidth={1.75} />}
        </button>
        <input
          ref={progressRef}
          className={styles.progress}
          type="range"
          min={0}
          max={1000}
          step={1}
          defaultValue={0}
          aria-label="Position in the video"
          aria-valuetext={`${clock(time.now)} of ${clock(time.total)}`}
          onInput={(event) => engineRef.current?.seek(Number(event.currentTarget.value) / 1000)}
        />
        <span className={styles.time} aria-hidden="true">{clock(time.now)} / {clock(time.total)}</span>
        {/* Geluid: verschijnt alleen als de video geluid heeft. Met een muis staat links van het icoon een dun schuifje
            voor het volume; op een gsm regel je het volume met de knoppen van je toestel. */}
        <div className={styles.audio}>
          <input
            className={styles.volume}
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume / 100}
            aria-label="Volume"
            style={{ "--volume": volume / 100 } as CSSProperties}
            onChange={(event) => engineRef.current?.setVolume(Number(event.target.value) * 100)}
          />
          <button type="button" className={`${styles.control} ${styles.sound}`} aria-label="Sound" aria-pressed={sound} onClick={() => engineRef.current?.setSound(!sound)}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 7.75h2.75L10 4.25v11.5l-4.25-3.5H3z" />
              {/* Eén icoon tegelijk: golfjes (geluid aan) of een kruisje naast de luidspreker (geluid uit) */}
              {sound ? <path d="M12.75 7.5a3.5 3.5 0 0 1 0 5M15 5.25a6.75 6.75 0 0 1 0 9.5" /> : <path d="M13.25 8l4 4M17.25 8l-4 4" />}
            </svg>
          </button>
        </div>
        <button type="button" className={`${styles.control} ${styles.full}`} aria-label="Full screen" onClick={() => engineRef.current?.fullscreen()}>
          <Maximize aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
      <button type="button" className={`${styles.control} ${styles.zoomClose}`} aria-label="Close video" onClick={() => engineRef.current?.zoomOut()}>
        <X aria-hidden="true" strokeWidth={1.75} />
      </button>

      <div ref={pageRef} className={styles.page}>
        {/* De bovenste rij: het kruisje. Scrolt de pagina, dan blijft de rij bovenaan staan
            en schuift het beeld eronderdoor. */}
        <div ref={barRef} className={styles.bar}>
          <Button ref={closeRef} className={styles.close} variant="ghost" aria-label="Close project" onClick={() => engineRef.current?.requestClose()}>
            <X aria-hidden="true" strokeWidth={1.75} />
          </Button>
        </div>

        <div ref={introRef} className={styles.intro}>
          {/* Het teken in de hoek zegt dat je het beeld groot kunt zetten (bij "minder beweging": dat het een film is) */}
          <div ref={heroRef} className={styles.hero} data-project-hero="" role="button" tabIndex={0} aria-label="Watch the video large" />

          <div ref={contentRef} key={opened} className={styles.content}>
            <TextReveal as="h2" text={project.title} delay={0.3} className={styles.title} />
            <div className={styles.case}>
              <div className={`${styles.story} piece`} style={{ "--piece-wait": "440ms", "--piece": 1 } as CSSProperties}>
                <p className={styles.lead}>{project.lead}</p>
                {project.body ? <p>{project.body}</p> : null}
              </div>
              <dl className={`${styles.info} piece`} style={{ "--piece-wait": "440ms", "--piece": 3 } as CSSProperties}>
                <div><dt>Role</dt><dd>{project.role}</dd></div>
                <div className={styles.year}><dt>Year</dt><dd>{project.year}</dd></div>
                <div><dt>Tools</dt><dd>{project.tools}</dd></div>
              </dl>
            </div>
          </div>

          {/* De wijzer naar het proces: staat stil onderaan het eerste scherm en verdwijnt zodra je scrolt */}
          {project.steps.length > 0 ? (
            <button key={`cue-${opened}`} type="button" className={`${styles.cue} piece`} style={{ "--piece-wait": "440ms", "--piece": 6 } as CSSProperties} onClick={() => engineRef.current?.toProcess()}>
              Process <ArrowDown aria-hidden="true" strokeWidth={1.75} />
            </button>
          ) : null}
        </div>

        {/* Onder het project: hoe het gemaakt is, en tot slot het volgende project. Verborgen bij een project zonder proces. */}
        <section ref={processRef} className={styles.process} aria-label="Process" hidden={project.steps.length === 0}>
          <div ref={stageRef} className={styles.stage}>
            {project.steps.map((step, index) => <Step key={`${project.slug}-${index}`} step={step} number={index + 1} total={project.steps.length} scroller={pageRef} />)}
            {projects.length > 1 ? (
              <div className={`${styles.step} ${styles.end}`} data-step="">
                <button type="button" className={styles.next} onClick={() => engineRef.current?.switchTo((current + 1) % projects.length)}>
                  <img src={next.video.poster} alt="" width={next.video.width} height={next.video.height} loading="lazy" decoding="async" style={{ "--next-ratio": next.video.width / next.video.height } as CSSProperties} />
                  <span className={styles.nextTitle}>{next.title}</span>
                  <span className={styles.nextLabel}>Next project <ArrowRight aria-hidden="true" strokeWidth={1.75} /></span>
                </button>
                <Link className={styles.contactLink} href="/contact">Get in touch</Link>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* De laag waarin de video groot staat */}
      <div ref={zoomRef} className={styles.zoom} hidden tabIndex={-1} role="group" aria-label={`${project.title}, video`} />
    </div>
  );
}

/** Eén stap van het proces: groot beeld en tekst ernaast. De tekst komt binnen zodra de stap in beeld schuift. */
function Step({ step, number, total, scroller }: { step: ProjectStep; number: number; total: number; scroller: React.RefObject<HTMLDivElement | null> }) {
  const textRef = useRef<HTMLDivElement>(null);
  // De tekst komt binnen zodra de helft ervan in beeld is, en begint pas opnieuw nadat de stap helemaal uit beeld
  // is geweest. Zo verdwijnt of herbegint ze nooit terwijl je ze ziet, ook niet als je met je vinger heen en weer
  // schuift. Het kenmerk data-in staat rechtstreeks op het element en de CSS doet de rest: tijdens het scrollen
  // wordt er niets aan de pagina verbouwd, dus het vastklikken van de browser wordt nooit gestoord.
  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.intersectionRatio >= 0.5) text.setAttribute("data-in", "");
        else if (entry.intersectionRatio <= 0) text.removeAttribute("data-in");
      },
      { root: scroller.current, threshold: [0, 0.5] },
    );
    observer.observe(text);
    return () => observer.disconnect();
  }, [scroller]);
  const shape = { ...(step.ratio ? { "--step-ratio": step.ratio } : {}), ...(step.share ? { "--step-share": step.share } : {}) } as CSSProperties;

  return (
    <div className={styles.step} data-step="" style={shape}>
      <img
        src={step.image}
        srcSet={`${step.small} ${step.smallWidth}w, ${step.image} ${step.width}w`}
        sizes="(max-width: 768px) 100vw, 55vw"
        width={step.width}
        height={step.height}
        alt={step.alt}
        loading="lazy"
        decoding="async"
      />
      <div ref={textRef} className={styles.text}>
        <TextReveal as="h3" text={step.title} className={styles.stepTitle} />
        <p className={styles.stepBody}>{step.text}</p>
        <dl className={styles.info}>
          <div><dt>Step</dt><dd>{String(number).padStart(2, "0")} / {String(total).padStart(2, "0")}</dd></div>
          <div><dt>Tools</dt><dd>{step.tools}</dd></div>
        </dl>
      </div>
    </div>
  );
}
