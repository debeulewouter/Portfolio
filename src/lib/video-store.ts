// Video's bewaren op het toestel, zodat ze meteen spelen.
//
// Safari (en dus elke iPhone) bewaart video's niet zoals beelden of scripts: bij elk bezoek downloadt hij ze opnieuw,
// en zolang dat duurt zie je een stilstaand beeld. Daarom bewaart de site ze zelf, in de opslag van de browser:
//   - op de intro, Me en Contact wordt de video van het nieuwste project op de achtergrond opgehaald en bewaard,
//     in stukken van 2 MB. Ga je intussen naar een andere pagina, dan gaat het verder waar het stopte;
//   - Work en de achtergrond vragen eerst hier of een video al volledig bewaard is. Zo ja, dan speelt hij van de schijf
//     en begint hij meteen. Zo nee, dan komt hij van het internet.
// Mag of kan de browser niets bewaren (heel strenge privacy)? Dan komt alles gewoon van het internet.

import { BACKDROP, projects } from "./projects";

const PART = 2 * 1024 * 1024; // de grootte van één stuk

export interface VideoSources {
  src: string;
  hevc?: string;
  phone?: string;
}

let hevc: boolean | null = null;

function playsHevc() {
  if (hevc === null) hevc = Boolean(document.createElement("video").canPlayType('video/mp4; codecs="hvc1.1.6.L123.B0"'));
  return hevc;
}

/** Welk bestand past bij dit toestel? HEVC weegt ongeveer de helft bij hetzelfde beeld; kent de browser het niet, dan blijft het de gewone video. */
export function pickSource(video: VideoSources) {
  const smallScreen = window.matchMedia("(max-width: 768px), (max-height: 560px) and (orientation: landscape)").matches;
  const light = (smallScreen && video.phone) || video.hevc;
  return (playsHevc() && light) || video.src;
}

/** De naam waaronder stuk n van een video bewaard wordt. */
const partKey = (url: string, n: number | "") => `${url}${url.includes("?") ? "&" : "?"}part=${n}`;

/** Geeft een adres waarop de video van de schijf speelt, of null als hij niet volledig bewaard is. */
export async function localUrl(url: string): Promise<string | null> {
  try {
    const cache = await caches.open("videos");
    const first = await cache.match(partKey(url, 0));
    if (!first) return null;

    const count = Math.ceil(Number(first.headers.get("X-Total")) / PART);
    const rest = await Promise.all(Array.from({ length: count - 1 }, (_, i) => cache.match(partKey(url, i + 1))));
    if (rest.some((part) => !part)) return null;

    const parts = await Promise.all([first, ...(rest as Response[])].map((part) => part.blob()));
    return URL.createObjectURL(new Blob(parts, { type: "video/mp4" }));
  } catch {
    return null;
  }
}

/** Haalt de stukken van één video op die nog ontbreken, en bewaart ze. */
async function save(cache: Cache, url: string) {
  let total = Infinity; // de grootte van het bestand: die kennen we na het eerste stuk

  for (let n = 0; n * PART < total; n++) {
    const kept = await cache.match(partKey(url, n));
    if (kept) {
      total = Number(kept.headers.get("X-Total"));
      continue;
    }

    const response = await fetch(url, { headers: { Range: `bytes=${n * PART}-${(n + 1) * PART - 1}` } });
    if (response.status !== 206) return; // de server geeft geen stukken: dan bewaren we niets
    total = Number(response.headers.get("Content-Range")?.split("/")[1]);
    if (!Number.isFinite(total)) return;
    await cache.put(partKey(url, n), new Response(await response.blob(), { headers: { "X-Total": String(total) } }));
  }
}

let filling = false;

/**
 * Bewaart de achtergrond en (behalve op Work zelf) de video van het nieuwste project, en ruimt oude versies op.
 * Op Work niet: daar spelen de video's al van het internet, en twee keer tegelijk ophalen maakt alles trager.
 */
export async function fillVideoStore(onWork: boolean) {
  if (filling) return;
  filling = true;
  try {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return; // de bezoeker wil data sparen

    const wanted = [BACKDROP];
    const cards = [...projects].reverse().map((project) => pickSource(project.video)); // het nieuwste eerst

    // Wat bewaard is maar niet meer gebruikt wordt (een oudere versie van een video), gaat weg
    const cache = await caches.open("videos");
    const current = [...wanted, ...cards].map((url) => partKey(url, ""));
    for (const request of await cache.keys()) {
      if (!current.some((key) => request.url.includes(key))) await cache.delete(request);
    }

    // Zonder HEVC zijn er alleen de zware versies (tot 43 MB): die halen we niet op de achtergrond.
    // Alleen het nieuwste project: de rest streamt Work zelf, anders haalt een iPhone alles twee keer op.
    if (playsHevc() && !onWork) wanted.push(...cards.slice(0, 1));
    for (const url of wanted) await save(cache, url);
  } catch {
    // Lukt het bewaren niet, dan is dat geen ramp: de video's komen dan van het internet
  } finally {
    filling = false;
  }
}
