// Die Abfahrt am Ende des Auftakts: erst fährt der Bus ganz aus dem Bild, dann gibt die Szene den Blick auf die App frei.
import { afterEach, describe, expect, it, vi } from 'vitest';
import generated from '../../generated/content.json';
import type { Content } from '../../shared/content-schema.ts';
import { climb, curtain, depart, DEPART_MS } from './motion.ts';

const node = {} as Element;
const motion = (reduced: boolean) => vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) });
afterEach(() => vi.unstubAllGlobals());

/** Wie weit die Ebene mit dem Bus nach `ms` verschoben ist, in Prozent ihrer Breite (negativ = nach links). */
function shift(ms: number): number {
  const gone = Math.min(1, ms / DEPART_MS);
  const css = depart(node).css!(1 - gone, gone);
  return Number(/translateX\((-?[\d.]+)%\)/.exec(css)?.[1] ?? 0);
}

describe('Vom Deck in die Kajüte', () => {
  const at = (side: -1 | 1, t: number) => Number(/translateY\((-?[\d.]+)%\)/.exec(climb(node, { side, still: false }).css!(t, 1 - t))![1]);

  it('das Deck liegt über der Kajüte: Beide Ansichten fahren in dieselbe Richtung und bleiben Kante an Kante', () => {
    motion(false);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(at(1, t) - at(-1, 1 - t)).toBeCloseTo(100);
    expect(at(1, 0)).toBe(100);
    expect(at(-1, 0)).toBe(-100);
    expect(at(1, 1)).toBeCloseTo(0);
  });

  it('ohne Fahrt, wenn gerade ein Stück seinen Platz sucht', () => {
    motion(false);
    expect(climb(node, { side: 1, still: true })).toEqual({ duration: 0 });
  });
});

describe('Abfahrt', () => {
  it('der Bus steht erst, rollt dann nur nach links und ist am Ende ganz aus dem Bild', () => {
    motion(false);
    expect(shift(0)).toBe(0);
    expect(shift(DEPART_MS * 0.2)).toBe(0);
    const way = Array.from({ length: 23 }, (_, i) => shift(i * 100));
    way.forEach((x, i) => expect(x, `nach ${i * 100} ms`).toBeLessThanOrEqual(way[i - 1] ?? 0));
    // Die Zeichnung füllt die Ebene von Rand zu Rand: Bei −100 % ist sicher nichts mehr von ihr zu sehen.
    expect(shift(DEPART_MS)).toBeLessThanOrEqual(-100);
  });

  it('die Szene blendet erst aus, wenn das Heck des Busses das Bild verlassen hat', () => {
    motion(false);
    const opening = (generated as unknown as Content).chapters.find((chapter) => chapter.opening)!.opening!;
    const width = Number(opening.front.viewBox.split(' ')[2]);
    // Lage und Maßstab des Busses stehen an der äußersten Gruppe der Zeichnung; er selbst ist wie seine Räume 800 breit.
    const [, left, scale] = /translate\(([\d.]+) [\d.]+\) scale\(([\d.]+)\)/.exec(opening.front.body)!;
    const rear = ((Number(left) + 800 * Number(scale)) / width) * 100;
    expect(rear).toBeGreaterThan(50);
    expect(rear + shift(curtain(node).delay!)).toBeLessThanOrEqual(0);
  });

  it('das Boot gleitet mit dem Bug voran nach rechts hinaus, erst langsam, und ist am Ende ganz aus dem Bild', () => {
    motion(false);
    const at = (gone: number) => Number(/translate\((-?[\d.]+(?:e-\d+)?)%/.exec(depart(node, 'boat').css!(1 - gone, gone))![1]);
    expect(depart(node, 'boat').duration).toBe(DEPART_MS);
    expect(at(0)).toBe(0);
    const way = Array.from({ length: 21 }, (_, i) => at(i / 20));
    way.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(way[i - 1] ?? 0));
    expect(at(0.2)).toBeLessThan(10);
    expect(at(1)).toBeGreaterThanOrEqual(100);
  });

  it('mit "Bewegung reduzieren" fährt und blendet nichts', () => {
    motion(true);
    expect(depart(node)).toEqual({ duration: 0 });
    expect(depart(node, 'boat')).toEqual({ duration: 0 });
    expect(climb(node, { side: 1, still: false })).toEqual({ duration: 0 });
    expect(curtain(node)).toEqual({ duration: 0 });
  });
});
