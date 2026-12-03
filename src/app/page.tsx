import type { Metadata } from "next";
import { preload } from "react-dom";
import { Work } from "@/components/site/work";
import { projects } from "@/lib/projects";
import { StructuredData } from "@/components/site/structured-data";
import { siteData } from "@/lib/site";

// Titel, tekst en deelkaartje van de startpagina staan in layout.tsx: dit is het gewone adres van de site.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Home is Work: wie debeulewouter.com opent, ziet meteen de projecten. Er is geen intro meer.
// /work.html blijft bestaan (oude links en het menu) en toont dezelfde pagina.
export default function Home() {
  // Het eerste beeld dat je ziet (de poster van het nieuwste project) haalt de browser meteen op
  const newest = projects[projects.length - 1];
  if (newest) preload(newest.video.poster, { as: "image", fetchPriority: "high" });

  return (
    <>
      {/* Voor Google: de naam van de site en wie erachter zit. Dit moet op de startpagina staan. */}
      <StructuredData data={siteData} />
      <Work />
    </>
  );
}
