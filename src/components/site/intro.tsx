"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { projects } from "@/lib/projects";
import styles from "./intro.module.css";

const WORD = "PORTFOLIO";

/** Zo lang na de start vertrekken de letters weer, in milliseconden. De laatste letter is na ongeveer 2 seconden
 *  geland (de stilte vooraf meegeteld), daarna staat het woord nog ruim een halve seconde stil. */
const STAY = 2600;
/** Zo lang blijft het scherm leeg nadat de laatste letter weg is, voor Work verschijnt.
 *  Zonder die adempauze valt Work er te snel achteraan. */
const PAUSE = 600;
/** Zo lang bouwt Work zich daarna trager op dan na een gewone klik (zie data-from-intro in globals.css). */
const CALM = 6000;

/**
 * Het woord in letters knippen, zodat elke letter apart kan bewegen.
 * Losse letters verliezen hun fijnafstelling: de T en de F staan dan net anders dan in het gewone woord.
 * Daarom meten we eerst waar elke letter in het gewone woord staat, en zetten we ze daarna exact zo terug.
 */
function splitLetters(element: HTMLElement) {
  const text = element.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return;
  const characters = [...(element.textContent ?? "")];
  const fontSize = parseFloat(getComputedStyle(element).fontSize);

  // 1. Meten in het gewone woord: waar begint elke letter?
  const range = document.createRange();
  const starts = characters.map((_, index) => {
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    return range.getBoundingClientRect().left;
  });

  // 2. Elke letter in een eigen vakje. --i is zijn plaats: de CSS laat elke letter iets later starten.
  element.textContent = "";
  const letters = characters.map((character, index) => {
    const letter = document.createElement("span");
    letter.className = styles.letter!;
    letter.textContent = character;
    letter.style.setProperty("--i", String(index));
    element.append(letter);
    return letter;
  });

  // 3. Het verschil met het gewone woord bijsturen. In em: zo klopt het ook als het venster van maat verandert.
  const widths = letters.map((letter) => letter.getBoundingClientRect().width);
  letters.forEach((letter, index) => {
    if (index === 0) return;
    const correction = starts[index]! - starts[index - 1]! - widths[index - 1]!;
    letter.style.marginLeft = `${correction / fontSize}em`;
  });
}

/**
 * Home: het woord PORTFOLIO in het midden. De letters komen één voor één van onder een rand omhoog, staan even stil
 * en vertrekken dan één voor één naar boven. Daarna gaat de pagina door naar Work.
 * De animaties zelf staan in intro.module.css.
 */
export function Intro() {
  const router = useRouter();
  const introRef = useRef<HTMLHeadingElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const intro = introRef.current!, word = wordRef.current!;
    let stopped = false;
    const timers: number[] = [];
    const wait = (time: number) => new Promise<void>((resolve) => { timers.push(window.setTimeout(resolve, time)); });

    // Haal Work alvast op terwijl je hier kijkt, dan staat het eerste beeld er meteen
    router.prefetch("/work");
    const newest = projects[projects.length - 1];
    if (newest) new Image().src = newest.video.poster;

    // De letters vertrekken. Zodra de laatste weg is, en na een korte adempauze: door naar Work.
    async function leave() {
      intro.setAttribute("data-leaving", "");
      const leaving = intro.getAnimations({ subtree: true }).map((animation) => animation.finished);
      await Promise.all(leaving).catch(() => {});
      await wait(PAUSE);
      if (stopped) return;
      // Een briefje voor Work: "je komt van de intro". Dan bouwt Work zich rustig op (zie globals.css).
      const root = document.documentElement;
      root.setAttribute("data-from-intro", "");
      window.setTimeout(() => root.removeAttribute("data-from-intro"), CALM);
      // replace: zo kom je met de terugknop niet opnieuw op dit scherm
      router.replace("/work");
    }

    // Pas starten als het lettertype er is: meten en knippen moet in de juiste letter gebeuren.
    // Komt het lettertype niet binnen 1,5 seconde, dan starten we toch.
    const style = getComputedStyle(word);
    Promise.race([document.fonts.load(`${style.fontWeight} 1em ${style.fontFamily}`), wait(1500)])
      .catch(() => {})
      .then(async () => {
        if (stopped) return;
        splitLetters(word);
        intro.setAttribute("data-playing", "");
        await wait(STAY);
        if (!stopped) leave();
      });

    return () => {
      stopped = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      // Het woord weer heel, zodat een nieuwe start opnieuw kan meten en knippen
      word.textContent = WORD;
      intro.removeAttribute("data-playing");
      intro.removeAttribute("data-leaving");
    };
  }, [router]);

  return (
    <main className={styles.page}>
      {/* aria-label: een schermlezer leest het woord, niet de losse letters.
          De span is het venster waar de letters doorheen schuiven (zie .word in intro.module.css). */}
      <h1 ref={introRef} className={styles.intro} aria-label="Portfolio">
        <span ref={wordRef} className={styles.word} aria-hidden="true" suppressHydrationWarning>{WORD}</span>
      </h1>
      {/* Zonder JavaScript start de animatie niet en gaat de pagina niet vanzelf door:
          dan staat het woord er gewoon, met de link naar Work eronder */}
      <noscript>
        <style>{`.${styles.intro} { opacity: 1; }`}</style>
        <a className={styles.fallback} href="/work.html">View work</a>
      </noscript>
    </main>
  );
}
