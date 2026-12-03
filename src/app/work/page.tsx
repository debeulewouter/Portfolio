import type { Metadata } from "next";
import { preload } from "react-dom";
import { Work } from "@/components/site/work";
import { projects } from "@/lib/projects";
import { share } from "@/lib/site";

const description = "Portfolio of Wouter De Beule, a motion designer based in Antwerp, focused on 3D animation, motion graphics and real-time visuals.";

export const metadata: Metadata = {
  title: "Work",
  description,
  // Dezelfde pagina als het gewone adres van de site: voor Google telt dat ene adres
  alternates: { canonical: "/" },
  openGraph: share("/", "Work · Wouter De Beule", description),
};

export default function WorkPage() {
  // Het eerste beeld dat je ziet (de poster van het nieuwste project) haalt de browser meteen op
  const newest = projects[projects.length - 1];
  if (newest) preload(newest.video.poster, { as: "image", fetchPriority: "high" });

  return <Work />;
}
