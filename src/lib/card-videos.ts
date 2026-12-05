// De video's in de kaarten van Work. Er is maar één video per project: die verhuist van de kaart naar de
// projectpagina en terug (zie components/site/project-view.tsx). Wat we over een video weten, houden we hier bij,
// zodat de carrousel en de projectpagina hetzelfde zien.

export interface CardVideoState {
  /** Heeft al eens gespeeld: dan speelt hij daarna zodra er iets van te zien is. */
  hasStarted: boolean;
  /** Staat volledig op het toestel (zie lib/video-store.ts): spelen kost dan geen data. */
  isStored: boolean;
  /** Staat (genoeg) in beeld. */
  visible: boolean;
  /** Zet de opmaak van de video terug nadat de projectpagina ze weghaalde (de poster als achtergrond). */
  restoreStyle?: () => void;
}

const states = new WeakMap<HTMLVideoElement, CardVideoState>();

// Welke kaart in het midden van de carrousel staat: alleen die video speelt (zie components/site/work.tsx)
let activeCard = -1;

export function setActiveCard(index: number) {
  activeCard = index;
}

export function isActiveCard(index: number) {
  return index === activeCard;
}

export function cardVideoState(video: HTMLVideoElement) {
  let state = states.get(video);
  if (!state) {
    state = { hasStarted: false, isStored: false, visible: false };
    states.set(video, state);
  }
  return state;
}

export function playCardVideo(video: HTMLVideoElement) {
  cardVideoState(video).hasStarted = true;
  video.muted = true;
  video.play().catch(() => {}); // mag niet afspelen? Dan blijft de stilstaande poster staan
}
