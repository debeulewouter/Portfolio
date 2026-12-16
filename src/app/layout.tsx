import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@/components/arc/foundation.css";
import "./globals.css";
import { Header } from "@/components/site/header";
import { NAME, SITE, share } from "@/lib/site";
import { VideoStoreFiller } from "@/components/site/video-store-filler";

// De lettertypes staan in je eigen map (src/fonts): geen wachten op een andere server.
// Arc gebruikt Geist voor grote koppen en Inter voor al de rest.
const inter = localFont({ src: "../fonts/inter-latin.woff2", variable: "--font-inter", weight: "400 600", display: "swap" });
const geist = localFont({ src: "../fonts/geist-medium-latin.woff2", variable: "--font-geist", weight: "500", display: "swap" });

const title = "Wouter De Beule · Motion designer";
const description = "Portfolio of Wouter De Beule, a motion designer based in Antwerp, focused on 3D animation, motion graphics and real-time visuals.";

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
  // Klikt iemand door naar Instagram of LinkedIn, dan ziet die site alleen dat de bezoeker van debeulewouter.com komt, niet van welke pagina.
  referrer: "strict-origin-when-cross-origin",
  // Bewijs voor Google Search Console dat deze site van jou is. Laat dit staan: zonder dit verlies je de toegang daar.
  verification: { google: "NzAsMbNBJ1QkLaqTabITk3KvWR8EtTfzunTGxrr4K6o" },
};

// Een rustige, witte site: de projecten zijn het enige dat kleur geeft. De browserbalk op gsm kleurt mee.
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-arc-density="comfortable" className={`${inter.variable} ${geist.variable}`}>
      <body>
        <VideoStoreFiller />
        <Header />
        {children}
      </body>
    </html>
  );
}
