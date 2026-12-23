import { describe, expect, it } from 'vitest';
import { createMeter } from './meter.ts';
import { createQuality, SETTLE, START, STEPS, WINDOW } from './quality.ts';

/** Spielt `frames` Bilder, deren Abstand vom Gerät und der gerade gewählten Schärfe abhängt. */
function play(gap: (sharpness: number) => number, frames = 40 * WINDOW) {
  const quality = createQuality();
  const seen: number[] = [quality.sharpness];
  for (let i = 0; i < frames; i += 1) if (quality.add(gap(quality.sharpness))) seen.push(quality.sharpness);
  return { quality, seen };
}

describe('Schärfe', () => {
  it('ein flüssiges iPhone behält die Anfangsstufe', () => {
    expect(play(() => 16.7).seen).toEqual([START]);
  });

  it('ein langsames wird weicher, bis es reicht', () => {
    // Der Aufwand wächst mit der Zahl der Bildpunkte.
    expect(play((sharpness) => Math.max(16.7, 14 * sharpness * sharpness)).seen).toEqual([1.5, 1]);
  });

  it('ein sehr langsames geht zwei Stufen hinunter, nie weiter', () => {
    const { seen, quality } = play((sharpness) => 45 * sharpness * sharpness);
    expect(seen).toEqual([1.5, 1, 0.75]);
    expect(quality.changes).toBe(2);
  });

  it('im Stromsparmodus (30 Bilder je Sekunde, gleich wie scharf) bleibt es am Ende scharf', () => {
    expect(play(() => 33.3).seen).toEqual([1.5, 1, 1.5]);
  });

  it('einzelne Aussetzer ändern nichts', () => {
    let i = 0;
    expect(play(() => (++i % 6 === 0 ? 90 : 16.7)).seen).toEqual([START]);
  });

  it('nach einer Unterbrechung zählt eine angefangene Messung nicht', () => {
    const quality = createQuality();
    for (let i = 0; i < SETTLE + WINDOW - 1; i += 1) quality.add(40);
    quality.reset();
    for (let i = 0; i < SETTLE + WINDOW - 1; i += 1) expect(quality.add(40)).toBe(false);
    expect(quality.add(40)).toBe(true);
  });

  it('die Anfangsstufe ist eine der Stufen, und sie fallen', () => {
    expect(STEPS).toContain(START);
    expect([...STEPS].sort((a, b) => b - a)).toEqual([...STEPS]);
  });
});

describe('Messung', () => {
  const rest = { sharpness: 1.5, changes: 0, breaks: 1, lost: 0, finished: true };

  it('zählt Bilder je Sekunde im Ganzen und je Einstellung, dazu die zu späten', () => {
    const meter = createMeter();
    meter.add(0, 3, 'harbour');
    for (let i = 0; i < 60; i += 1) meter.add(1000 / 60, 3, 'harbour');
    for (let i = 0; i < 30; i += 1) meter.add(1000 / 30, 5, 'boat');
    const report = meter.report(rest);
    expect(report).toMatchObject({ fps: 45, gap: 16.7, work: 3, shots: [['harbour', 60], ['boat', 30]], ...rest });
    expect(report.late).toBeCloseTo(33.3, 1);
  });

  it('ohne ein einziges Bild entsteht kein Unsinn', () => {
    expect(createMeter().report(rest)).toMatchObject({ fps: 0, gap: 0, late: 0, work: 0, shots: [] });
  });
});
