// De bewegende achtergrond staat stil zolang een project open is. Speelt hij mee, dan lopen er twee video's met
// een verschillend tempo (achtergrond 24, project 25 beelden per seconde) en verlaagt Chrome het tempo van het hele
// scherm: de projectvideo slaat dan beelden over en hapert.

let video: HTMLVideoElement | null = null;
let held = false;
let allowed = true; // bij "minder beweging" speelt de achtergrond nooit

export function registerBackdrop(element: HTMLVideoElement | null, canPlay = true) {
  video = element;
  allowed = canPlay;
}

/** Start de achtergrond pas (hij laadt soms later dan de pagina) terwijl er een project open staat? Dan meteen weer stil. */
export function backdropHeld() {
  return held;
}

export function holdBackdrop(hold: boolean) {
  held = hold;
  if (!video) return;
  if (hold) video.pause();
  else if (allowed) video.play().catch(() => {});
}
