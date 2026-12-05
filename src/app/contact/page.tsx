import type { Metadata } from "next";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { INSTAGRAM, LINKEDIN, share } from "@/lib/site";
import styles from "./contact.module.css";

const description = "Get in touch with Wouter De Beule, a motion designer based in Antwerp. Open to internships and freelance work.";

export const metadata: Metadata = {
  title: "Contact",
  description,
  alternates: { canonical: "/contact" },
  openGraph: share("/contact", "Contact · Wouter De Beule", description),
};

const MAIL = "contact@debeulewouter.com";
const piece = (place: number) => ({ "--piece": place }) as React.CSSProperties;

export default function Contact() {
  return (
    <main className={styles.page}>
      <section className={styles.contact}>
        <div className={styles.head}>
          <TextReveal as="h1" text="Let’s work together" delay={0.08} className={styles.title} />
          {/* Het adres opent je mailprogramma. Wie dat niet gebruikt, kopieert het met de knop van Arc ernaast.
              Adres en kopieerteken staan samen in het midden (zie .copy in contact.module.css). */}
          <div className={`${styles.mailRow} piece`} style={piece(3)}>
            <a className={styles.mail} href={`mailto:${MAIL}`}>{MAIL}</a>
            <span className={styles.copy}>
              <CopyButton value={MAIL} label="Copy email address" iconOnly variant="plain" />
            </span>
          </div>
          {/* Waar een studio naar zoekt: staat direct onder je adres, niet als kleinste regel onderaan */}
          <p className={`${styles.availability} piece`} style={piece(4)}>Open to internships and freelance work</p>
        </div>

        <footer className={styles.footer}>
          {/* Je profielen. target="_blank" opent ze in een nieuw tabblad, zo blijft je portfolio open. */}
          <p className={`${styles.socials} piece`} style={piece(5)}>
            <a href={INSTAGRAM} target="_blank" rel="noopener">Instagram</a>
            <a href={LINKEDIN} target="_blank" rel="noopener">LinkedIn</a>
          </p>
          <p className={`${styles.meta} piece`} style={piece(6)}>Antwerp, Belgium</p>
        </footer>
      </section>
    </main>
  );
}
