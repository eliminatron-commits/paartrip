import { describe, expect, it } from 'vitest';
import { tilt } from './tilt.ts';

describe('tilt', () => {
  it('derselbe Schlüssel ergibt immer denselben Winkel', () => {
    expect(tilt('photo-a', 2)).toBe(tilt('photo-a', 2));
  });

  it('der Winkel bleibt innerhalb der Spanne', () => {
    for (let i = 0; i < 200; i++) expect(Math.abs(tilt(`id-${i}`, 2.2))).toBeLessThanOrEqual(2.2);
  });

  it('verschiedene Schlüssel ergeben verschiedene Winkel, nicht immer denselben', () => {
    const angles = new Set(Array.from({ length: 50 }, (_, i) => tilt(`t3-photo-sky-${i}`, 2)));
    expect(angles.size).toBeGreaterThan(10);
  });
});
