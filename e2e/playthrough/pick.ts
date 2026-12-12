// Ein kleiner, wiederholbarer Zufall für den Durchlauf: Jede Aufgabe bekommt ihre Nummer als Saat. So spielt jeder
// Lauf dieselben Antworten, ohne dass sie im Test stehen, und ein Fehler lässt sich nachspielen.

/** Mulberry32: gleichverteilte Zahlen in [0, 1) aus einer Saat. */
export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Eine ganze Zahl von 0 bis `size - 1`. */
export const below = (next: () => number, size: number): number => Math.floor(next() * size);

/** Die Dinge in zufälliger Reihenfolge (Fisher-Yates). */
export function shuffled<T>(next: () => number, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = below(next, i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Zwei Ziffern: "07". */
export const pad = (n: number): string => String(n).padStart(2, '0');
