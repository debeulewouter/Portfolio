"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import { projects } from "@/lib/projects";
import styles from "./intro.module.css";

/** Zo lang na de start vertrekt het woord weer, in milliseconden: het staat dan ruim een seconde stil. */
const STAY = 2200;
/** Zo lang blijft het scherm leeg nadat het woord weg is, voor Work verschijnt. Zonder die adempauze valt Work er te snel achteraan. */
const PAUSE = 450;

/**
 * Home: alleen het woord Portfolio in het midden. Het komt in beeld (de text-reveal van Arc), staat even stil
 * en vervaagt. Daarna gaat de pagina door naar Work.
 */
export function Intro() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // Haal Work alvast op terwijl je hier kijkt, dan staat het eerste beeld er meteen
    router.prefetch("/work");
    const newest = projects[projects.length - 1];
    if (newest) new Image().src = newest.video.poster;

    const leave = window.setTimeout(() => setLeaving(true), STAY);
    // replace: zo kom je met de terugknop niet opnieuw op dit scherm
    const go = window.setTimeout(() => router.replace("/work"), STAY + PAUSE);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(go);
    };
  }, [router]);

  return (
    <main className={styles.intro} data-leaving={leaving || undefined}>
      <TextReveal as="h1" text="Portfolio" delay={0.35} className={styles.word} />
      {/* Zonder JavaScript gaat de pagina niet vanzelf door: dan staat hier de link naar Work */}
      <noscript>
        <a className={styles.fallback} href="/work.html">View work</a>
      </noscript>
    </main>
  );
}
