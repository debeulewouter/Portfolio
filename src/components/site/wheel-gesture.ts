/**
 * Herkent vegen in de stroom van wielbewegingen (muiswiel, trackpad, Magic Mouse).
 *
 * Een trackpad of Magic Mouse rolt na een veeg nog een seconde of langer uit: een stroom van steeds zwakkere
 * bewegingen vlak na elkaar. Die horen allemaal bij dezelfde veeg. Een nieuwe veeg begint na een echte pauze,
 * bij een andere richting, of als de bewegingen tijdens het uitrollen weer duidelijk aansterken (je veegt opnieuw
 * terwijl de vorige nog uitrolt).
 *
 * Geef elke beweging door met feed(). spent zegt of de lopende veeg haar stap al gezet heeft; spend() zet dat.
 */
export function wheelGesture() {
  let lastTime = 0; // wanneer de vorige beweging gebeurde
  let lastSize = 0; // hoe groot ze was
  let lastSpeed = 0; // en hoe snel (pixels per milliseconde)
  let dense = false; // kwamen de bewegingen vlak na elkaar (trackpad), of los van elkaar (klikjes van een muiswiel)?
  let peak = 0; // de sterkste beweging van deze veeg
  let fallen = false; // is de veeg over haar hoogtepunt, dus aan het uitrollen?
  let low = 0; // de zwakste beweging sinds ze uitrolt: vanaf daar meten we of er een nieuwe veeg begint
  let lowSpeed = 0;
  let lastDirection = 0;
  let spent = false;

  return {
    get spent() {
      return spent;
    },
    spend() {
      spent = true;
    },
    /** time: de tijd van de beweging zelf (event.timeStamp), size: aantal pixels, direction: 1 omlaag of -1 omhoog */
    feed(time: number, size: number, direction: number) {
      const pause = time - lastTime;
      const speed = size / Math.max(pause, 4);
      // Hapert de pagina, dan voegt de browser de bewegingen die wachtten samen tot één grote. Dat lijkt een pauze,
      // maar de veeg liep gewoon door: de snelheid is dan nog ongeveer die van daarvoor.
      const continued = dense && pause < 400 && speed >= lastSpeed * 0.3;
      let fresh = (pause >= 120 && !continued) || (size >= 4 && direction !== lastDirection);
      if (!fresh) {
        peak = Math.max(peak, size);
        if (size <= lastSize) {
          low = size;
          lowSpeed = speed;
          if (size < peak * 0.6) fallen = true;
        } else if (fallen && size > low * 2 + 8 && speed > lowSpeed * 1.6) {
          fresh = true; // sterker dan het uitrollen: een nieuwe veeg
        }
      }
      if (fresh) {
        spent = false;
        peak = size;
        fallen = false;
        low = size;
        lowSpeed = Infinity;
      }
      dense = pause < 40 || continued;
      lastTime = time;
      lastSize = size;
      lastSpeed = speed;
      if (size >= 4) lastDirection = direction;
    },
  };
}
