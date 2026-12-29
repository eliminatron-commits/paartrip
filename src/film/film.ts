// Ein live gerechneter Film: was der Abspieler vom Bild erwartet und wie er das Drehbuch liest (seine Form: shared/film-script.ts).
// Reine Funktionen ohne Browser, damit Vitest sie prüfen kann. Zeiten sind Filmsekunden ab dem ersten Bild.
import type { FilmScript } from '../../shared/film-script.ts';

/** Ein aufgebauter Film auf seinem Canvas. Ein Bild hängt nur von den Argumenten und der Bildgröße ab. */
export interface Film {
  readonly gl: WebGL2RenderingContext;
  /** Bildgröße in CSS-Pixeln, Schärfe in Bildpunkten je CSS-Pixel. Leert das Canvas: danach gleich zeichnen. */
  resize(width: number, height: number, sharpness: number): void;
  /** `wait`: Sekunden, die das Meer an der Geste weiterlief, während die Handlung stand. */
  renderAt(time: number, wait?: number): void;
  /** Standbild der ruhigen Fassung; mit `from` und u < 1 die Überblendung aus dem vorigen. */
  renderStill(at: number, from?: number | null, u?: number): void;
  titleScale(): number;
  dispose(): void;
}

export interface Shot {
  id: string;
  start: number;
  end: number;
}

export interface FilmModule {
  DURATION: number;
  SHOTS: readonly Shot[];
  createFilm(canvas: HTMLCanvasElement, options?: { onStep?: () => void; keep?: boolean }): Promise<Film>;
}

export type { FilmScript };
export type Caption = FilmScript['captions'][number];
export type Gate = NonNullable<FilmScript['gate']>;
export type Loop = keyof FilmScript['loops'];
export type Cue = FilmScript['cues'][number]['cue'];
export type Level = readonly (readonly [time: number, value: number])[];

/** Dieselbe weiche Kurve wie im Bild (kit.js). */
export function smooth(from: number, to: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return u * u * u * (u * (u * 6 - 15) + 10);
}

const APPEAR = 0.9;
const LEAVE = 0.7;
const RISE_PX = 10;

/** Welche Texte zur Zeit t im Bild stehen (Index in `captions`). */
export function captionsAt(script: Pick<FilmScript, 'captions'>, time: number): number[] {
  return script.captions.flatMap((caption, index) => (time > caption.from && time < (caption.to ?? Infinity) ? [index] : []));
}

/** Deckkraft und Versatz eines Texts: blendet auf und steigt dabei ein wenig, blendet aus (ohne `to` nie). */
export function captionLook(caption: Pick<Caption, 'from' | 'to'>, time: number): { opacity: number; rise: number } {
  return {
    opacity: smooth(caption.from, caption.from + APPEAR, time) * (caption.to === undefined ? 1 : 1 - smooth(caption.to - LEAVE, caption.to, time)),
    rise: (1 - smooth(caption.from, caption.from + APPEAR + 0.2, time)) * RISE_PX,
  };
}

/** Am Anfang hellt sich das Bild aus der Nacht auf: 1 = dunkel, 0 = frei. */
export const darknessAt = (time: number): number => 1 - smooth(-0.1, 1.5, time);

export function levelAt(level: Level = [], time: number): number {
  const next = level.findIndex(([at]) => at >= time);
  if (next === 0) return level[0]![1];
  if (next < 0) return level.at(-1)?.[1] ?? 0;
  const [a, from] = level[next - 1]!;
  const [b, to] = level[next]!;
  return from + ((to - from) * (time - a)) / (b - a);
}

/** Klänge, die zwischen zwei Bildern fällig wurden. */
export function cuesBetween(script: Pick<FilmScript, 'cues'>, after: number, until: number): Cue[] {
  return script.cues.filter(({ at }) => at > after && at <= until).map(({ cue }) => cue);
}

/** Die Seite der ruhigen Fassung, zu der eine Filmzeit gehört. */
export function pageAt(script: Pick<FilmScript, 'pages'>, time: number): number {
  const page = script.pages.findIndex(({ until }) => until === undefined || time < until);
  return page < 0 ? script.pages.length - 1 : page;
}

export function shotAt(shots: readonly Shot[], time: number): string {
  return (shots.find(({ end }) => time < end) ?? shots.at(-1))?.id ?? '';
}
