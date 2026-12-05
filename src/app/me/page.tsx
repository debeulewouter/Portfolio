import type { Metadata } from "next";
import Link from "next/link";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import { StructuredData } from "@/components/site/structured-data";
import { profileData, share } from "@/lib/site";
import styles from "./me.module.css";

const description = "Wouter De Beule is a motion designer studying Graphic and Digital Media at Artesis Plantijn Hogeschool in Antwerp. Visuals that feel alive and tell a story.";

// In Google heet deze pagina "About": "Me" zegt daar te weinig. In je menu blijft ze gewoon Me.
export const metadata: Metadata = {
  title: "About",
  description,
  alternates: { canonical: "/me" },
  openGraph: share("/me", "About · Wouter De Beule", description),
};

export default function Me() {
  return (
    <main className={styles.page}>
      <StructuredData data={profileData} />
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
            Graphic and Digital&nbsp;Media at Artesis Plantijn Hogeschool in Antwerp,
            where I’m always experimenting, learning and finding new ways to&nbsp;grow.
          </p>
          {/* Een weg verder: wie je verhaal leest, wil je misschien meteen iets vragen */}
          <p className={`${styles.links} piece`} style={{ "--piece": 4 } as React.CSSProperties}>
            <Link href="/contact">Get in touch</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
