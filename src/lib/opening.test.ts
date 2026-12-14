// Wann der Auftakt eines Kapitels erscheint – mit den echten Inhalten (Kapitel 2 hat einen, Kapitel 1 nicht).
import { describe, expect, it } from 'vitest';
import generated from '../../generated/content.json';
import type { Content } from '../../shared/content-schema.ts';
import type { DoneTask } from '../../shared/model.ts';
import { openingFor, openingKey } from './opening.ts';

const content = generated as unknown as Content;
const one = content.chapters.find((c) => c.number === 1)!;
const two = content.chapters.find((c) => c.number === 2)!;
const firstStop = two.milestones[0]!;

/** Die Sicht eines Hauses in Kapitel `chapter` nach `done` erledigten Aufgaben. */
const view = (chapter: number, done = 0, houseId = 'house-1') => ({ houseId, chapter, done: Array.from({ length: done }, () => ({}) as DoneTask) });

describe('openingFor', () => {
  it('in Kapitel 1 gibt es keinen, auch nicht nach der letzten Aufgabe', () => {
    for (const done of [0, one.tasks.length]) expect(openingFor(view(1, done), one, [])).toBeNull();
  });

  it('vor dem Wechsel zeigt die App ihn nicht, auch wenn ihr Bündel Kapitel 2 schon kennt', () => {
    expect(openingFor(view(1, one.tasks.length), two, [])).toBeNull();
  });

  it('erscheint mit Kapitel 2, bis dieses Gerät ihn gesehen hat', () => {
    expect(openingFor(view(2), two, [])).toBe(two.opening);
    expect(openingFor(view(2), two, [openingKey(view(2))])).toBeNull();
  });

  it('wer das Kapitel schon begonnen hat, sieht ihn noch – bis zum Ende des ersten Halts', () => {
    expect(openingFor(view(2, firstStop - 1), two, [])).toBe(two.opening);
    expect(openingFor(view(2, firstStop), two, [])).toBeNull();
    expect(openingFor(view(2, two.tasks.length), two, [])).toBeNull();
  });

  it('der Merker gilt je Haus und Kapitel', () => {
    const seen = [openingKey(view(2, 0, 'old-house')), openingKey(view(1))];
    expect(openingFor(view(2), two, seen)).toBe(two.opening);
  });
});
