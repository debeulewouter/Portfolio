import type { Metadata } from "next";
import { preload } from "react-dom";
import { Work } from "@/components/site/work";
import { projects } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Work",
  description: "Work by Wouter De Beule, a motion designer based in Antwerp, focused on 3D animation and real-time visuals.",
  // Dezelfde pagina als het gewone adres van de site: voor Google telt dat ene adres
  alternates: { canonical: "/" },
  openGraph: { url: "/work.html", title: "Work · Wouter De Beule" },
};

export default function WorkPage() {
  // Het eerste beeld dat je ziet (de poster van het nieuwste project) haalt de browser meteen op
  const newest = projects[projects.length - 1];
  if (newest) preload(newest.video.poster, { as: "image", fetchPriority: "high" });

  return <Work />;
}
