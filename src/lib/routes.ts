// De pagina's van de site. GitHub Pages toont dezelfde pagina op /work en op /work.html: beide tellen.

export type Page = "intro" | "work" | "me" | "contact";

export const navigation = [
  { value: "work", label: "Work", href: "/work" },
  { value: "me", label: "Me", href: "/me" },
  { value: "contact", label: "Contact", href: "/contact" },
] as const;

export function pageOf(pathname: string | null): Page {
  const path = (pathname ?? "/").replace(/\.html$/, "").replace(/\/+$/, "");
  if (path.endsWith("/work")) return "work";
  if (path.endsWith("/me")) return "me";
  if (path.endsWith("/contact")) return "contact";
  return "intro";
}
