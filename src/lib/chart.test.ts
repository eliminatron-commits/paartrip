// Linien auf der Seekarte: weiche Bögen über Wegpunkte und der Ort des Boots auf ihnen.
import { describe, expect, it } from 'vitest';
import { curve, type Point, splitAt } from './chart.ts';

const lengthOf = (points: readonly Point[]) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i]![0], y - points[i]![1]), 0);

describe('Kurs', () => {
  const via: Point[] = [[0, 0], [100, 40], [160, 140], [90, 220]];

  it('ohne Wegpunkte bleibt es die gerade Linie von Halt zu Halt', () => {
    expect(curve([[12, 34], [56, 78]])).toEqual([[12, 34], [56, 78]]);
  });

  it('läuft durch jeden Wegpunkt, beginnt und endet genau an den Halten', () => {
    const line = curve(via);
    expect(line[0]).toEqual(via[0]);
    expect(line.at(-1)).toEqual(via.at(-1));
    for (const point of via) expect(line).toContainEqual(point);
  });

  it('ist weich: nirgends ein Knick', () => {
    const line = curve(via);
    for (let i = 1; i + 1 < line.length; i++) {
      const [a, b, c] = [line[i - 1]!, line[i]!, line[i + 1]!];
      const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
      const degrees = Math.abs((((turn * 180) / Math.PI + 540) % 360) - 180);
      expect(degrees, `bei Punkt ${i}`).toBeLessThan(20);
    }
  });
});

describe('Ort des Boots', () => {
  const line: Point[] = [[0, 0], [30, 40], [30, 90]];

  it('am Anfang, am Ende und dazwischen nach zurückgelegter Länge', () => {
    expect(splitAt(line, 0).at).toEqual([0, 0]);
    expect(splitAt(line, 0.5).at).toEqual([30, 40]);
    expect(splitAt(line, 0.75).at).toEqual([30, 65]);
    expect(splitAt(line, 1).at).toEqual([30, 90]);
  });

  it('was hinter ihm und was vor ihm liegt, ergibt zusammen den ganzen Weg', () => {
    for (const t of [0, 0.2, 0.5, 0.9, 1]) {
      const { before, at, after } = splitAt(line, t);
      expect(before.at(-1)).toEqual(at);
      expect(after[0]).toEqual(at);
      expect(lengthOf(before)).toBeCloseTo(t * lengthOf(line), 0);
      expect(lengthOf(before) + lengthOf(after)).toBeCloseTo(lengthOf(line), 0);
    }
  });

  it('liegen beide Enden aufeinander, steht es dort', () => {
    expect(splitAt([[5, 5], [5, 5]], 0.5).at).toEqual([5, 5]);
  });
});
