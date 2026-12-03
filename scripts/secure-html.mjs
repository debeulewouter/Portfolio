// Zet na het bouwen een veiligheidsregel (Content Security Policy) in elke pagina van out/.
//
// Wat die regel doet: de browser voert alleen scripts uit die van je eigen site komen. Raakt er ooit
// vreemde code in een pagina (via een gekaapt pakket of een fout), dan weigert de browser ze, en de
// pagina kan ook geen gegevens naar een andere server sturen.
//
// GitHub Pages laat geen eigen headers toe, daarom staat de regel als <meta> in de pagina zelf.
// Next zet een paar kleine scripts rechtstreeks in de pagina. Die krijgen elk een vingerafdruk (sha256) in de
// regel: alleen exact die scripts mogen draaien. Dit script rekent de vingerafdrukken bij elke build opnieuw uit,
// dus je hoeft hier niets aan te passen als de site verandert.
//
// Komt er ooit iets van een andere server bij (een ingesloten video, een lettertype, statistieken)?
// Zet dat adres dan bij de juiste regel in POLICY hieronder, anders blokkeert de browser het.

import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = "out";

/** Alles mag alleen van de eigen site komen ('self'), met een paar uitzonderingen die de site nodig heeft. */
const POLICY = (scriptHashes) => [
  "default-src 'self'",
  `script-src 'self' ${scriptHashes.join(" ")}`.trim(),
  "style-src 'self' 'unsafe-inline'", // de animaties zetten stijlen rechtstreeks op elementen
  "img-src 'self' data: blob:",
  "media-src 'self' blob:", // blob: = video's die de site zelf op het toestel bewaarde (lib/video-store.ts)
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "upgrade-insecure-requests",
].join("; ");

// Scripts met een ander type (zoals application/ld+json, de gegevens voor Google) voert de browser niet uit:
// die hebben geen vingerafdruk nodig.
const RUNS = /^(|module|text\/javascript|application\/javascript)$/i;
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
const CHARSET = /<meta charSet="utf-8"\s*\/?>/i;

async function pages(folder) {
  const found = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) found.push(...(await pages(path)));
    else if (entry.name.endsWith(".html")) found.push(path);
  }
  return found;
}

const files = await pages(OUT);
if (!files.length) throw new Error(`Geen pagina's gevonden in ${OUT}/: draai eerst "next build".`);

for (const file of files) {
  const html = await readFile(file, "utf8");
  if (html.includes('http-equiv="Content-Security-Policy"')) continue; // al gedaan

  const hashes = new Set();
  for (const [, attributes, code] of html.matchAll(INLINE_SCRIPT)) {
    const type = attributes.match(/\stype="([^"]*)"/i)?.[1] ?? "";
    if (RUNS.test(type) && code) hashes.add(`'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  }

  // De regel moet vóór het eerste script staan, anders geldt ze niet voor dat script: vlak na de tekenset dus.
  if (!CHARSET.test(html)) throw new Error(`${file}: geen <meta charSet> gevonden, de veiligheidsregel kan er niet in.`);
  const meta = `<meta http-equiv="Content-Security-Policy" content="${POLICY([...hashes])}"/>`;
  await writeFile(file, html.replace(CHARSET, (charset) => charset + meta));
  console.log(`veiligheidsregel in ${file} (${hashes.size} scripts)`);
}
