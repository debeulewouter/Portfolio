import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "@/components/arc/foundation.css";
import "./globals.css";
import { Backdrop } from "@/components/site/backdrop";
import { Header } from "@/components/site/header";
import { NAME, SITE, share } from "@/lib/site";

// De lettertypes staan in je eigen map (src/fonts): geen wachten op een andere server.
// Arc gebruikt Geist voor grote koppen en Inter voor al de rest.
const inter = localFont({ src: "../fonts/inter-latin.woff2", variable: "--font-inter", weight: "400 600", display: "swap" });
const geist = localFont({ src: "../fonts/geist-medium-latin.woff2", variable: "--font-geist", weight: "500", display: "swap" });

const title = "Wouter De Beule · Motion designer";
const description = "Portfolio of Wouter De Beule, a motion designer based in Antwerp. 3D animation and real-time visuals made with Cinema 4D, Unreal Engine and After Effects.";

// De titel (blauwe link) en de tekst die Google eronder toont, en het kaartje dat verschijnt als iemand je link deelt
// (WhatsApp, LinkedIn, iMessage). Elke pagina vult zijn eigen titel, tekst en adres in (zie page.tsx per pagina).
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: title, template: `%s · ${NAME}` },
  description,
  applicationName: NAME,
  authors: [{ name: NAME, url: SITE }],
  openGraph: share("/", title, description),
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Je eigen toestel niet meetellen: open één keer debeulewouter.com/?niet-tellen
// (en /?wel-tellen om het terug te draaien). Dit staat vóór Umami, zodat dat bezoek ook niet telt.
const ownVisits = `if (location.search === '?niet-tellen') localStorage.setItem('umami.disabled', '1');
if (location.search === '?wel-tellen') localStorage.removeItem('umami.disabled');`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-arc-density="comfortable" className={`${inter.variable} ${geist.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: ownVisits }} />
        {/* Bezoekersstatistieken (Umami, zonder cookies). data-domains: alleen de echte site telt mee, niet je tests. */}
        <Script src="https://cloud.umami.is/script.js" data-website-id="9738d61e-05c8-4a8d-b611-049cfe5210c3" data-domains="debeulewouter.com" strategy="afterInteractive" />
        <Backdrop />
        <Header />
        {children}
      </body>
    </html>
  );
}
