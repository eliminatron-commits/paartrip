// Misst, wie flüssig ein Film lief. Das Ergebnis bleibt auf dem Gerät und steht in den Einstellungen.
import { median } from './quality.ts';

/** Ab diesem Abstand ist ein Bild sichtbar zu spät (bei 60 je Sekunde wären es 16,7 ms). */
const LATE_MS = 25;

export interface FilmReport {
  /** Bilder je Sekunde über den ganzen Film. */
  fps: number;
  /** Mittlerer Abstand zweier Bilder in ms (Median). */
  gap: number;
  /** Anteil der zu späten Bilder in Prozent. */
  late: number;
  /** Rechenzeit der App je Bild in ms (Median), ohne die Grafikeinheit. */
  work: number;
  /** Bilder je Sekunde je Einstellung, in der Reihenfolge des Films. */
  shots: [id: string, fps: number][];
  sharpness: number;
  changes: number;
  /** Wie oft die App mitten im Film verlassen wurde. */
  breaks: number;
  /** Wie oft iOS der App die Grafik weggenommen hat. */
  lost: number;
  finished: boolean;
}

export interface Meter {
  add(gapMs: number, workMs: number, shot: string): void;
  readonly frames: number;
  report(rest: Pick<FilmReport, 'sharpness' | 'changes' | 'breaks' | 'lost' | 'finished'>): FilmReport;
}

const round = (value: number, digits = 1): number => Number(value.toFixed(digits));

export function createMeter(): Meter {
  const gaps: number[] = [];
  const work: number[] = [];
  const shots = new Map<string, { frames: number; ms: number }>();
  const rate = (frames: number, ms: number) => (ms > 0 ? Math.round((frames * 1000) / ms) : 0);
  return {
    get frames() {
      return gaps.length;
    },
    add(gapMs, workMs, shot) {
      // Das erste Bild nach dem Start oder einer Pause hat keinen Abstand.
      if (gapMs <= 0) return;
      gaps.push(gapMs);
      work.push(workMs);
      const entry = shots.get(shot) ?? { frames: 0, ms: 0 };
      entry.frames += 1;
      entry.ms += gapMs;
      shots.set(shot, entry);
    },
    report(rest) {
      const total = gaps.reduce((sum, gap) => sum + gap, 0);
      return {
        fps: rate(gaps.length, total),
        gap: round(median(gaps)),
        late: gaps.length ? round((gaps.filter((gap) => gap > LATE_MS).length * 100) / gaps.length) : 0,
        work: round(median(work)),
        shots: [...shots].map(([id, { frames, ms }]) => [id, rate(frames, ms)]),
        ...rest,
      };
    },
  };
}
