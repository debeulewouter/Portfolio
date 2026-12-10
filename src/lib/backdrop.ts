// De aurora achter de site staat stil zolang een project open is: dan krijgt de projectvideo de grafische kaart
// helemaal voor zich alleen en hapert hij niet.

export interface BackdropControl {
  pause(): void;
  resume(): void;
}

let control: BackdropControl | null = null;
let held = false;

export function registerBackdrop(next: BackdropControl | null) {
  control = next;
  if (held) control?.pause();
}

export function holdBackdrop(hold: boolean) {
  held = hold;
  if (hold) control?.pause();
  else control?.resume();
}
