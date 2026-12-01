// De pagina's van de site. GitHub Pages toont dezelfde pagina op /work en op /work.html: beide tellen.
// Het gewone adres (debeulewouter.com zonder iets erachter) toont Work: daar begint de site.

export type Page = "work" | "me" | "contact";

export const navigation = [
  { value: "work", label: "Work", href: "/work" },
  { value: "me", label: "Me", href: "/me" },
  { value: "contact", label: "Contact", href: "/contact" },
] as const;

export function pageOf(pathname: string | null): Page {
  const path = (pathname ?? "/").replace(/\.html$/, "").replace(/\/+$/, "");
  if (path.endsWith("/me")) return "me";
  if (path.endsWith("/contact")) return "contact";
  return "work";
}
