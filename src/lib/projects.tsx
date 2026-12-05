import type { ReactNode } from "react";

// Alle projecten van de Work pagina, van oud naar nieuw. Een nieuw project zet je onderaan:
// het nieuwste staat vanzelf in het midden van de carrousel.
//
// Per project:
//   video   de gewone versie (src), dezelfde video in het lichtere HEVC-formaat voor een computer of tablet (hevc)
//           en een nog lichtere versie voor een gsm (phone). poster is het stilstaande beeld tot de video speelt.
//   lead    de eerste, grote zin op de projectpagina. body is de uitleg eronder (mag weg).
//   steps   het proces: per stap een beeld (16:9, 1600 en 960 breed), een korte titel, één of twee zinnen en de tools.
//           Een beeld in een ander formaat krijgt zelf een ratio (breedte gedeeld door hoogte); een vierkant ook share 0.55.
//
//   is een spatie waar de regel niet mag afbreken (bv. "real time" blijft samen).

export interface ProjectVideo {
  src: string;
  hevc: string;
  phone: string;
  poster: string;
  width: number;
  height: number;
}

export interface ProjectStep {
  image: string;
  small: string;
  smallWidth: number;
  width: number;
  height: number;
  alt: string;
  title: string;
  text: ReactNode;
  tools: string;
  ratio?: number;
  share?: number;
}

export interface Project {
  slug: string;
  title: string;
  year: string;
  kind: string;
  role: string;
  tools: string;
  video: ProjectVideo;
  lead: string;
  body?: ReactNode;
  steps: ProjectStep[];
}

/** Woorden die samen op één regel blijven (bv. post-processing, nooit afbreken na "post-"). */
const together = (text: string) => <span style={{ whiteSpace: "nowrap" }}>{text}</span>;

const step = (project: string, number: number, version: string, size: { width: number; height: number; smallWidth: number }) => ({
  image: `/images/project-${project}-process-${number}.jpg?v=${version}`,
  small: `/images/project-${project}-process-${number}-small.jpg?v=${version}`,
  ...size,
});

const square = { width: 1200, height: 1200, smallWidth: 720, ratio: 1, share: 0.55 };
const wide = { width: 1600, height: 900, smallWidth: 960 };

export const projects: Project[] = [
  {
    slug: "pyro",
    title: "Pyro",
    year: "2026",
    kind: "Particle simulation",
    role: "Concept, 3D & motion",
    tools: "Cinema 4D, After Effects",
    video: {
      src: "/videos/project-01.mp4?v=2026-11-04k",
      hevc: "/videos/project-01-hevc.mp4?v=2026-11-17",
      phone: "/videos/project-01-phone.mp4?v=2026-11-16b",
      poster: "/images/project-01.jpg?v=2026-11-04k",
      width: 1080,
      height: 1080,
    },
    // Kort gehouden: het beeld van Pyro is vierkant en dus hoog. Met één zin past het hele project op het
    // eerste scherm van een gsm, zoals bij de andere projecten. Het proces eronder vertelt de rest.
    lead: "One of my initials, built entirely from particles.",
    steps: [
      {
        ...step("01", 1, "2026-11-29d", square),
        alt: "The letter W made of colourful particles",
        title: "My initial, poured from particles",
        text: "A text spline feeds a Point Generator, so the particles land in the shape of the W. Emitters, an attractor and turbulence keep them moving.",
        tools: "Cinema 4D particles",
      },
      {
        ...step("01", 2, "2026-11-29d", square),
        alt: "Close-up of the particles flowing like paint",
        title: "It moves like thick paint",
        text: "Gravity, turbulence and a collider on the floor push the particles around, so they pile up, slide and break apart again.",
        tools: "Cinema 4D particles",
      },
      {
        ...step("01", 3, "2026-11-29d", square),
        alt: "Raw Redshift render of the particle letter",
        title: "Colour from the simulation",
        text: "A Color Mapper gives every particle a value; in Redshift a ramp turns it into teal, yellow and red. A studio HDRI and area lights do the rest.",
        tools: "Redshift",
      },
      {
        ...step("01", 4, "2026-11-29d", { width: 1600, height: 800, smallWidth: 960 }),
        ratio: 2,
        alt: "The same frame before and after grading in After Effects",
        title: "Finished in After Effects",
        text: "Lumetri for colour, lens blur for depth and a touch of sharpening. Left the raw render, right the final frame.",
        tools: "After Effects, Premiere Pro",
      },
    ],
  },
  {
    slug: "product-visualiser",
    title: "Product Visualiser",
    year: "2026",
    kind: "Real-time configurator",
    role: "Concept, 3D & animation",
    tools: "Unreal Engine, Cinema 4D, Premiere Pro",
    video: {
      src: "/videos/project-02.mp4?v=2026-11-05",
      hevc: "/videos/project-02-hevc.mp4?v=2026-11-17",
      phone: "/videos/project-02-phone.mp4?v=2026-11-16",
      poster: "/images/project-02.jpg?v=2026-11-05",
      width: 1920,
      height: 1080,
    },
    lead: "A skateboard you can customise in real time.",
    body: "A product animation shows off the board, then the configurator takes over: deck graphics, wheels, lighting and camera views.",
    steps: [
      {
        ...step("02", 1, "2026-11-29d", wide),
        alt: "The skateboard on a rail in the warehouse scene",
        title: "A board ready for close-ups",
        text: "A downloaded skateboard model, prepared in Cinema 4D and brought into Unreal as separate parts with their own textures: deck, trucks, wheels and bearings.",
        tools: "Cinema 4D, Unreal Engine",
      },
      {
        ...step("02", 2, "2026-11-29d", wide),
        alt: "Close-up of a skateboard wheel from the intro",
        title: "A seven-shot product intro",
        text: "Seven cameras in Sequencer, from the wheels to the hero shot. The camera curves are smoothed so every move flows into the next.",
        tools: "Sequencer, Cine Camera",
      },
      {
        ...step("02", 3, "2026-11-29d", wide),
        alt: "The configurator with orange wheels and the option buttons",
        title: "Every part changes in real time",
        text: "The Variant Manager holds the options: deck prints, wheels and trucks. Buttons in the interface switch them while the camera keeps moving.",
        tools: "Variant Manager, UMG",
      },
      {
        ...step("02", 4, "2026-11-29d", wide),
        alt: "The configurator in the night lighting",
        title: "Day or night, in one click",
        text: "Lighting is a variant too. The final video, cut in Premiere Pro, adds skate sounds and clicks to every change.",
        tools: "Unreal Engine, Premiere Pro",
      },
    ],
  },
  {
    slug: "abstract-animation",
    title: "Abstract Animation",
    year: "2026",
    kind: "3D environment, Unreal Engine",
    role: "Concept, 3D & animation",
    tools: "Unreal Engine, Premiere Pro",
    video: {
      src: "/videos/project-03.mp4?v=2026-11-29b",
      hevc: "/videos/project-03-hevc.mp4?v=2026-11-29b",
      phone: "/videos/project-03-phone.mp4?v=2026-11-29b",
      poster: "/images/project-03.jpg?v=2026-11-29",
      width: 1920,
      height: 1080,
    },
    lead: "A forest floor that comes to life.",
    body: <>An {together("8-second")} piece, rendered in Unreal Engine&nbsp;5 with Niagara particles and {together("post-processing")}.</>,
    steps: [
      {
        ...step("03", 1, "2026-11-29d", wide),
        alt: "Render of the forest floor with the empty mossy trunk",
        title: "A forest floor built from scans",
        text: "Every plant, leaf and the fallen trunk is a Megascans scan. A low camera at 34 mm slides along the trunk.",
        tools: "Unreal Engine, Megascans",
      },
      {
        ...step("03", 2, "2026-11-29d", wide),
        alt: "Unreal Engine editor with the mushroom growth halfway in Sequencer",
        title: "Mushrooms that grow out of the bark",
        text: "Three Cloners place them on hidden copies of the trunk. Twelve spheres move away from the bark in Sequencer, and wherever their edge passes, a mushroom grows.",
        tools: "Motion Design: Cloner, Effectors",
      },
      {
        ...step("03", 3, "2026-11-29d", wide),
        alt: "Niagara particle system with the dust emitter",
        title: "A little more magic",
        text: "Six glow lights follow the growth. In Niagara, spores rise from the mushrooms next to dust in the moonbeam.",
        tools: "Niagara, point lights",
      },
      {
        ...step("03", 4, "2026-11-29d", wide),
        alt: "Close-up render of the mushrooms on the mossy trunk",
        title: "Focus, look and render",
        text: "A focus pull from the ground to the mushrooms at f/2.8, a Post Process Volume for exposure, bloom and grain, rendered in 4K.",
        tools: "Post Process Volume, Movie Render Queue",
      },
    ],
  },
];

/** De achtergrondvideo achter elke pagina. */
export const BACKDROP = "/videos/backdrop.mp4?v=7";
