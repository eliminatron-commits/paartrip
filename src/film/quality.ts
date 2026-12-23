// Schärfe des Bilds: Kommt das Gerät nicht nach, wird es eine Stufe weicher gerechnet. Bringt das nichts, liegt es nicht an der
// Arbeit, sondern am Stromsparmodus (iOS zeigt dann nur 30 Bilder je Sekunde) – dann gleich wieder scharf.

/** Bildpunkte je CSS-Pixel. */
export const STEPS = [2, 1.5, 1, 0.75] as const;
export const START = 1.5;
/** So viele Bilder ergeben ein Urteil. */
export const WINDOW = 30;
/** Bilder direkt nach dem Start oder einem Wechsel zählen nicht: Da legt der Browser noch Speicher an. */
export const SETTLE = 12;
const SLOW_MS = 22;
/** Um mindestens so viel muss eine Stufe helfen. */
const HELPS = 0.85;
const MAX_CHANGES = 2;

export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)]! : 0;
};

export interface Quality {
  readonly sharpness: number;
  readonly changes: number;
  /** Nach jedem Bild mit dem Abstand zum vorigen; true, wenn sich die Schärfe eben geändert hat. */
  add(gapMs: number): boolean;
  /** Nach einer Unterbrechung: angefangene Messung verwerfen. */
  reset(): void;
}

export function createQuality(): Quality {
  let step = STEPS.indexOf(START);
  let changes = 0;
  let skip = SETTLE;
  let gaps: number[] = [];
  let before: number | null = null;
  const change = (to: number) => {
    step = to;
    changes += 1;
    skip = SETTLE;
    return true;
  };
  return {
    get sharpness() {
      return STEPS[step]!;
    },
    get changes() {
      return changes;
    },
    reset() {
      gaps = [];
      skip = SETTLE;
    },
    add(gapMs) {
      if (skip > 0) {
        skip -= 1;
        return false;
      }
      gaps.push(gapMs);
      if (gaps.length < WINDOW) return false;
      const now = median(gaps);
      gaps = [];
      const was = before;
      before = null;
      if (changes >= MAX_CHANGES) return false;
      if (was !== null && now > was * HELPS) return change(step - 1);
      if (now <= SLOW_MS || step === STEPS.length - 1) return false;
      before = now;
      return change(step + 1);
    },
  };
}
