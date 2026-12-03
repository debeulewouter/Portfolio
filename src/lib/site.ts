import type { Metadata } from "next";

// Alles wat Google en deelkaartjes (WhatsApp, LinkedIn, iMessage) over je site moeten weten, op één plek.
// Verandert je naam, je functie of een profiel? Pas het hier aan en het klopt overal.

export const SITE = "https://debeulewouter.com";
export const NAME = "Wouter De Beule";
export const ROLE = "Motion designer";

export const INSTAGRAM = "https://www.instagram.com/debeulewouter/";
export const LINKEDIN = "https://www.linkedin.com/in/wouter-de-beule-013489438/";

/** Het beeld dat verschijnt als iemand je link deelt. */
const SHARE_IMAGE = { url: "/images/project-02.jpg", width: 1920, height: 1080, alt: "Still from Product Visualiser, a project by Wouter De Beule" };

/** Het deelkaartje van een pagina. Elke pagina geeft alleen zijn eigen adres, titel en tekst mee:
    het beeld en de naam van de site komen er vanzelf bij. */
export function share(url: string, title: string, description: string): Metadata["openGraph"] {
  return { type: "website", siteName: NAME, locale: "en_GB", url, title, description, images: [SHARE_IMAGE] };
}

// Gestructureerde gegevens: dezelfde informatie, maar in een vorm die Google kan lezen.
// Bezoekers zien dit niet. Google gebruikt het voor de naam boven je zoekresultaat en om je profielen aan je site te koppelen.

const person = {
  "@type": "Person",
  "@id": `${SITE}/#person`,
  name: NAME,
  url: SITE,
  image: `${SITE}/images/me.jpg`,
  jobTitle: ROLE,
  description: "Motion designer based in Antwerp, focused on 3D animation and real-time visuals.",
  address: { "@type": "PostalAddress", addressLocality: "Antwerp", addressCountry: "BE" },
  knowsAbout: ["Motion design", "3D animation", "Real-time visuals", "Cinema 4D", "Unreal Engine", "After Effects"],
  sameAs: [INSTAGRAM, LINKEDIN],
};

/** Voor de startpagina: de naam van de site en wie erachter zit. */
export const siteData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE}/#website`,
      name: NAME,
      alternateName: ["Wouter De Beule Portfolio", "debeulewouter.com"],
      url: `${SITE}/`,
      inLanguage: "en",
      publisher: { "@id": `${SITE}/#person` },
    },
    person,
  ],
};

/** Voor de pagina Me: dit is een profielpagina over één persoon. */
export const profileData = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  url: `${SITE}/me`,
  mainEntity: person,
};
