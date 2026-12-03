/** Zet gestructureerde gegevens (zie src/lib/site.ts) in de pagina. Onzichtbaar voor bezoekers, leesbaar voor Google.
    Het teken < wordt vervangen, zodat de tekst nooit per ongeluk als een stukje pagina gelezen wordt. */
export function StructuredData({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
