import type { Metadata } from "next";
import Link from "next/link";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import styles from "./not-found.module.css";

// Een adres dat niet bestaat (een typfout, of een oude link). GitHub Pages toont dan deze pagina (404.html).
// Zelfde opbouw als Contact: één zin in het midden en een weg terug naar je werk.
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <TextReveal as="h1" text="This page doesn’t exist" delay={0.08} className={styles.title} />
        <p className={`${styles.text} piece`} style={{ "--piece": 3 } as React.CSSProperties}>
          The link may be old, or there’s a typo in the address.
        </p>
        <Link className={`${styles.back} piece`} style={{ "--piece": 4 } as React.CSSProperties} href="/work">
          See the work
        </Link>
      </div>
    </main>
  );
}
