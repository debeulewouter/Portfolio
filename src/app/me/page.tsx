import type { Metadata } from "next";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import styles from "./me.module.css";

export const metadata: Metadata = {
  title: "Me",
  description: "About Wouter De Beule, a motion designer based in Antwerp, focused on 3D animation and real-time visuals.",
  alternates: { canonical: "/me.html" },
  openGraph: { url: "/me.html", title: "Me · Wouter De Beule" },
};

export default function Me() {
  return (
    <main className={styles.page}>
      <section className={styles.me}>
        {/* Je foto. width en height = de echte maat, zo houdt de browser meteen plaats vrij en springt de tekst
            niet weg terwijl de foto laadt. Twee versies: de browser neemt de lichte (AVIF, 40 KB) als hij die kent,
            anders de gewone JPEG (133 KB). */}
        <picture className={styles.picture}>
          <source srcSet="/images/me.avif" type="image/avif" />
          <img className={`${styles.photo} piece`} src="/images/me.jpg" alt="Portrait of Wouter" width={1254} height={1254} fetchPriority="high" decoding="sync" />
        </picture>

        <div className={styles.text}>
          <TextReveal as="h1" text="Hi, I’m Wouter" delay={0.16} className={styles.title} />
          <p className={`${styles.intro} piece`} style={{ "--piece": 3 } as React.CSSProperties}>
            I’m a&nbsp;motion designer who loves bringing ideas to life through movement.
            I’m all about visuals that feel alive and tell a&nbsp;story. I’m currently studying
            Graphic and Digital&nbsp;Media at Artesis Plantijn Hogeschool in&nbsp;Antwerp,
            where I’m always experimenting, learning and finding new ways to&nbsp;grow.
          </p>
        </div>
      </section>
    </main>
  );
}
