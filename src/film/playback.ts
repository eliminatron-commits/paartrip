// Die Uhr eines Films, ohne Browser prüfbar. Sie zählt Abstände zwischen Bildern, nie die Bilder selbst: 30, 60 und 120 Bilder je
// Sekunde ergeben denselben Film. An der Geste steht die Handlung, das Meer läuft weiter (`wait`).
import type { Gate } from './film.ts';

/** Mehr zählt ein einzelner Abstand nicht: Ein Aussetzer verzögert den Film, er überspringt nichts. */
export const MAX_GAP_MS = 100;
/** Bilder, die dichter folgen, werden ausgelassen: 60 je Sekunde genügen, 120 kosten nur Strom. */
export const MIN_GAP_MS = 12;
/** So schnell kommt die Handlung nach der Geste in Gang bzw. zur Ruhe (Zeitkonstante in s). */
const EASE = 0.14;

/** Abstand zum vorigen gezeigten Bild in ms; null, wenn dieses auszulassen ist. Das erste Bild nach einer Pause hat Abstand 0. */
export function createFrameClock(): { tick(now: number): number | null; pause(): void } {
  let last: number | null = null;
  return {
    tick(now) {
      if (last === null) {
        last = now;
        return 0;
      }
      const gap = now - last;
      if (gap < MIN_GAP_MS) return null;
      last = now;
      return gap;
    },
    pause() {
      last = null;
    },
  };
}

export interface Playback {
  readonly time: number;
  readonly wait: number;
  readonly ended: boolean;
  /** Wartet die Handlung gerade auf die Geste – oder läuft sie mit ihr? `fill` 0…1: wie weit sie ist. */
  readonly gate: { open: boolean; fill: number };
  step(gapMs: number, holding: boolean): void;
  /** Die Geste ist erledigt, ohne zu halten (Vorlesehilfe, Tastatur). */
  passGate(): void;
}

export function createPlayback(duration: number, gate: Gate | null, start = 0): Playback {
  let time = start;
  let wait = 0;
  let rate = 1;
  let idle = 0;
  let passed = false;
  const inGate = () => gate !== null && time >= gate.from && time < gate.to;
  return {
    get time() {
      return time;
    },
    get wait() {
      return wait;
    },
    get ended() {
      return time >= duration;
    },
    get gate() {
      return { open: inGate() && !passed, fill: gate ? Math.min(1, Math.max(0, (time - gate.from) / (gate.to - gate.from))) : 0 };
    },
    passGate() {
      passed = true;
    },
    step(gapMs, holding) {
      const dt = Math.min(gapMs, MAX_GAP_MS) / 1000;
      const waiting = inGate() && !passed && !holding;
      idle = waiting ? idle + dt : 0;
      if (gate && idle >= gate.patience) passed = true;
      const goal = waiting && !passed ? 0 : 1;
      rate += (goal - rate) * (1 - Math.exp(-dt / EASE));
      if (Math.abs(goal - rate) < 0.004) rate = goal;
      let next = Math.min(duration, time + dt * rate);
      // Vor der Geste kommt das Bild von selbst zur Ruhe: genau dort anhalten, nicht ein Stück dahinter.
      if (gate && !passed && !holding && time < gate.from && next >= gate.from) {
        next = gate.from;
        rate = 0;
      }
      wait += dt - (next - time);
      time = next;
    },
  };
}
