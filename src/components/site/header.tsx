"use client";

import { useEffect } from "react";
import type { MouseEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SiteHeader } from "@/components/arc/blocks/site-header/site-header";
import { navigation, pageOf } from "@/lib/routes";
import styles from "./header.module.css";

const items = navigation.map((item) => ({ ...item }));

/**
 * Het menu: de site-header van Arc, met de drie pagina's in het midden en je naam linksboven
 * (zie header.module.css).
 * Ook op een gsm blijven de drie links zichtbaar: de menuknop van Arc gebruikt deze site niet.
 */
export function Header() {
  const router = useRouter();
  const page = pageOf(usePathname());

  // De andere pagina's alvast ophalen, zodat een klik meteen wisselt
  useEffect(() => {
    navigation.forEach((item) => router.prefetch(item.href));
  }, [router]);

  // Arc maakt gewone links. Een klik wisselt hier van pagina zonder alles opnieuw te laden: zo loopt de
  // achtergrond gewoon door. Cmd-klik en dergelijke (nieuw tabblad) volgen de link zoals altijd.
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as HTMLElement).closest("a[href]");
    const href = link?.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    event.preventDefault();
    // Sta je al op die pagina (bv. op Work via het gewone adres van de site)? Dan gebeurt er niets,
    // in plaats van dat de pagina zich opnieuw opbouwt. Op een pagina die niet bestaat (404) werkt elke link.
    if (page && pageOf(href) === page) return;
    router.push(href);
  };

  return (
    <div className={`site-header ${styles.header}`} onClickCapture={onClickCapture}>
      <SiteHeader
        variant="centered"
        label="Main"
        brand={{ name: "Wouter De Beule", href: "/work", mark: <></> }}
        items={items}
        current={page ?? undefined}
        secondaryAction={null}
        primaryAction={null}
        sticky={false}
        // Arc geeft de header een witte balk met een rand zodra de pagina scrolt. Deze site scrolt niet, maar een gsm
        // veert wel door als je veegt: zonder dit flitst die balk dan achter het menu.
        scrollThreshold={Number.POSITIVE_INFINITY}
      />
    </div>
  );
}
