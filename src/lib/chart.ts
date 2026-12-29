// Linien auf der Seekarte: Zwischen zwei Halten läuft der Kurs in weichen Bögen über Wegpunkte um das Land herum. Reine
// Rechnung, damit Vitest sie prüfen kann. Ohne Wegpunkte bleibt es die gerade Linie, die eine Reise über Land hat.
export type Point = [number, number];

/** So viele Stücke zwischen zwei Wegpunkten: Auf 400 Einheiten Kartenbreite sieht man keine Ecken mehr. */
const PIECES = 14;

/** Eine Kurve durch alle Punkte (Catmull-Rom); mit nur zwei Punkten sind es genau diese. */
export function curve(points: readonly Point[]): Point[] {
  if (points.length < 3) return [...points];
  const result: Point[] = [points[0]!];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p1, p2] = [points[i]!, points[i + 1]!];
    const [p0, p3] = [points[i - 1] ?? p1, points[i + 2] ?? p2];
    for (let k = 1; k <= PIECES; k++) {
      const t = k / PIECES;
      const at = (axis: 0 | 1) =>
        0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
      result.push(k === PIECES ? p2 : [round(at(0)), round(at(1))]);
    }
  }
  return result;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Teilt eine Linie bei `t` (0 … 1 ihrer Länge): was schon gefahren ist, wo das Boot liegt, was noch kommt. */
export function splitAt(points: readonly Point[], t: number): { before: Point[]; at: Point; after: Point[] } {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  let left = Math.min(1, Math.max(0, t)) * lengths.reduce((sum, length) => sum + length, 0);
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
  const [from, to] = [points[i]!, points[i + 1] ?? points[i]!];
  const share = lengths[i] ? Math.min(1, left / lengths[i]!) : 0;
  const at: Point = [round(from[0] + (to[0] - from[0]) * share), round(from[1] + (to[1] - from[1]) * share)];
  return { before: [...points.slice(0, i + 1), at], at, after: [at, ...points.slice(i + 1)] };
}
