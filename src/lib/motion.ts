// Übergänge der Oberfläche (Svelte-Transitions). Svelte spielt sie über die Web Animations API ab – die
// Regel für "Bewegung reduzieren" in app.css greift dort nicht, deshalb fragt jede Funktion selbst nach.
import type { TransitionConfig } from 'svelte/transition';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ein Bildschirm erscheint: blendet auf und rückt ein paar Pixel nach oben. */
export function arrive(_node: Element): TransitionConfig {
  if (calm()) return { duration: 0 };
  return {
    duration: 240,
    css: (t, u) => {
      const eased = 1 - u * u * u;
      return `opacity: ${eased}; transform: translateY(${(1 - eased) * 8}px)`;
    },
  };
}

/** Bis hierhin fällt das Stück (Anteil der Dauer), danach federt es nach. */
const LANDING = 0.5;

/**
 * Ein Stück kommt ins Haus: Es sinkt aus ein paar Einheiten Höhe auf seinen Platz, staucht sich beim
 * Aufsetzen ein wenig und federt zurück. Der Drehpunkt ist die Mitte der Unterkante des Felds (Raumkoordinaten).
 */
export function settle(_node: Element, { x, y }: { x: number; y: number }): TransitionConfig {
  if (calm()) return { duration: 0 };
  return {
    duration: 620,
    css: (t) => {
      if (t < LANDING) {
        const fall = t / LANDING;
        return `opacity: ${Math.min(1, fall * 2.5)}; transform-origin: ${x}px ${y}px; transform: translateY(${-14 * (1 - fall * fall)}px)`;
      }
      const after = (t - LANDING) / (1 - LANDING);
      const squash = Math.sin(after * Math.PI) * (1 - after * 0.6);
      return `transform-origin: ${x}px ${y}px; transform: scale(${1 + 0.05 * squash}, ${1 - 0.08 * squash})`;
    },
  };
}

/** Beim Aufsetzen wirbelt ein Hauch Staub auf: ein heller Ring am Boden, der sich weitet und verfliegt. */
export function puff(_node: Element, { x, y }: { x: number; y: number }): TransitionConfig {
  if (calm()) return { duration: 0 };
  return {
    delay: 620 * LANDING - 40,
    duration: 520,
    css: (t) => `transform-origin: ${x}px ${y}px; transform: scale(${0.5 + t * 0.8}); opacity: ${0.55 * (1 - t) * Math.min(1, t * 6)}`,
  };
}

/** Dauer, in der eine neue Landschaft über die alte blendet. */
const DISSOLVE_MS = 900;

/**
 * Die Landschaft hinter dem Bus wechselt mit dem Halt: Die neue blendet über die alte, die bis dahin vollständig
 * stehen bleibt (`out`) – so gibt es keinen Augenblick, in dem der Hintergrund durchscheint.
 */
export function dissolve(_node: Element, { fade }: { fade: 'in' | 'out' }): TransitionConfig {
  if (calm()) return { duration: 0 };
  return { duration: DISSOLVE_MS, css: fade === 'in' ? (t) => `opacity: ${t}` : () => 'opacity: 1' };
}

/** Dauer, in der der Blick auf dem Boot ein Stockwerk weiterfährt. */
const CLIMB_MS = 520;

/**
 * Vom Deck in die Kajüte und zurück: Beide Ansichten liegen übereinander (`side` −1 oben, 1 unten), der Blick fährt von der
 * einen zur anderen. `still`: ohne Fahrt – wenn gleichzeitig zum leuchtenden Platz gerollt wird, der sonst nicht ruhig läge.
 */
export function climb(_node: Element, { side, still }: { side: -1 | 1; still: boolean }): TransitionConfig {
  if (still || calm()) return { duration: 0 };
  return {
    duration: CLIMB_MS,
    css: (t) => {
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      return `transform: translateY(${(1 - eased) * side * 100}%)`;
    },
  };
}

/** Dauer der Abfahrt am Ende des Auftakts. */
export const DEPART_MS = 2200;
/** Bis hierhin (Anteil der Dauer) läuft nur der Motor: Der Bus steht und zittert. */
const IDLING = 0.22;

/**
 * Der Bus fährt los: Erst springt der Motor an, dann rollt er nach links aus dem Bild und wird dabei schneller. Er liegt
 * auf einer eigenen Ebene (src/screens/opening), bewegt wird nur sie als Ganzes – das bleibt auf dem iPhone flüssig.
 */
export function depart(_node: Element, noun: 'house' | 'bus' | 'boat' = 'bus'): TransitionConfig {
  if (calm()) return { duration: 0 };
  if (noun === 'boat') return { duration: DEPART_MS, css: (_t, gone) => sailAway(gone) };
  return {
    duration: DEPART_MS,
    css: (_t, gone) => {
      if (gone < IDLING) return `transform: translateY(${Math.sin((gone / IDLING) * Math.PI * 10) * 0.7}px)`;
      const way = (gone - IDLING) / (1 - IDLING);
      return `transform: translateX(${-106 * Math.pow(way, 2.1)}%)`;
    },
  };
}

/** Das Boot legt ab: Die Leine ist los, es neigt sich in den Wind und gleitet mit dem Bug voran nach rechts hinaus, ohne Motor und ohne Ruck. */
function sailAway(gone: number): string {
  const swell = Math.sin(gone * Math.PI * 3);
  const lean = Math.min(1, gone * 2.5);
  return `transform-origin: 50% 80%; transform: translate(${106 * Math.pow(gone, 1.9)}%, ${swell * 0.5}%) rotate(${lean * 1.6 + swell * 0.4}deg)`;
}

/** So lange ist die Abfahrt zu sehen. Ein Film, der danach kommt, blendet schon über ihr Ende – die App dahinter blitzt nicht auf. */
export const departing = (): number => (calm() ? 0 : DEPART_MS - 300);

/** Ein Film ist vorbei: Er gibt weich den Blick auf das frei, was unter ihm liegt. */
export function lift(_node: Element): TransitionConfig {
  if (calm()) return { duration: 0 };
  return { duration: 400, css: (t) => `opacity: ${t}` };
}

/** Die Szene bleibt stehen, bis der Bus aus dem Bild ist, und gibt erst dann den Blick auf die App frei. */
export function curtain(_node: Element): TransitionConfig {
  if (calm()) return { duration: 0 };
  return { delay: DEPART_MS - 100, duration: 400, css: (t) => `opacity: ${t}` };
}

/**
 * Eine Postkarte schaut hervor: Sie schiebt sich ein Stück von unten herein, dreht sich dabei gerade und federt
 * leicht nach. Gedacht für `in:peek|global`, damit sie auch beim Öffnen von Home erscheint.
 */
export function peek(_node: Element): TransitionConfig {
  if (calm()) return { duration: 0 };
  return {
    delay: 180,
    duration: 700,
    css: (t) => {
      // Überschwingt kurz (Wert > 1) und beruhigt sich dann.
      const spring = 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.5);
      return `opacity: ${Math.min(1, t * 3)}; transform: translateY(${(1 - spring) * 26}px) rotate(${(1 - spring) * -9}deg)`;
    },
  };
}
