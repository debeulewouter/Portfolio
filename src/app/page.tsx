import type { Metadata } from "next";
import { preload } from "react-dom";
import { Work } from "@/components/site/work";
import { projects } from "@/lib/projects";

export const metadata: Metadata = {
  description: "Work by Wouter De Beule, a motion designer based in Antwerp, focused on 3D animation and real-time visuals.",
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: "Wouter De Beule · Portfolio" },
};

// Home is Work: wie debeulewouter.com opent, ziet meteen de projecten. Er is geen intro meer.
// /work.html blijft bestaan (oude links en het menu) en toont dezelfde pagina.
export default function Home() {
  // Het eerste beeld dat je ziet (de poster van het nieuwste project) haalt de browser meteen op
  const newest = projects[projects.length - 1];
  if (newest) preload(newest.video.poster, { as: "image", fetchPriority: "high" });

  return <Work />;
}
