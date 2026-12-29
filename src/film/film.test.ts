import { describe, expect, it } from 'vitest';
import testFilm from '../../scripts/test-film.json';
import { filmFileSchema } from '../../shared/film-script.ts';
import { DURATION, SHOTS } from './casting-off/film.js';
import { captionLook, captionsAt, cuesBetween, darknessAt, levelAt, pageAt, shotAt } from './film.ts';

const SCRIPT = filmFileSchema.parse(testFilm);

describe('Bausteine', () => {
  it('Lautstärke: gerade Linie zwischen den Punkten, davor und danach gleichbleibend', () => {
    const level = [[2, 0.2], [4, 0.6], [6, 0]] as const;
    expect([0, 2, 3, 4, 5, 9].map((time) => Number(levelAt(level, time).toFixed(3)))).toEqual([0.2, 0.2, 0.4, 0.6, 0.3, 0]);
  });

  it('jeder Klang fällt in genau ein Bild, gleich wie die Bilder liegen', () => {
    for (const gap of [1 / 60, 1 / 30, 0.1]) {
      const played: string[] = [];
      for (let time = 0; time < SCRIPT.seconds; time += gap) played.push(...cuesBetween(SCRIPT, time, time + gap));
      expect(played).toEqual(SCRIPT.cues.map(({ cue }) => cue));
    }
  });

  it('ein Text blendet auf und wieder aus; in der Mitte steht er ganz da', () => {
    const caption = { from: 10, to: 14 };
    expect(captionLook(caption, 10)).toEqual({ opacity: 0, rise: 10 });
    expect(captionLook(caption, 12)).toEqual({ opacity: 1, rise: 0 });
    expect(captionLook(caption, 14).opacity).toBe(0);
    // Ohne Ende (der Titel) bleibt er stehen.
    expect(captionLook({ from: 10 }, 999)).toEqual({ opacity: 1, rise: 0 });
  });

  it('ohne Angabe ist ein Geräusch still', () => {
    expect(levelAt(undefined, 5)).toBe(0);
  });

  it('am Anfang ist es dunkel, nach anderthalb Sekunden frei', () => {
    expect(darknessAt(0)).toBeGreaterThan(0.95);
    expect(darknessAt(1.5)).toBe(0);
  });
});

describe('Drehbuch „Casting off“', () => {
  it('ist so lang wie das Bild, und dessen Einstellungen folgen lückenlos aufeinander', () => {
    expect(SCRIPT.seconds).toBeCloseTo(DURATION, 6);
    expect(SHOTS[0]!.start).toBe(0);
    for (const [index, shot] of SHOTS.entries()) expect(shot.end).toBeCloseTo(SHOTS[index + 1]?.start ?? DURATION, 6);
    expect(SHOTS.map((shot) => shotAt(SHOTS, (shot.start + shot.end) / 2))).toEqual(SHOTS.map(({ id }) => id));
    expect(shotAt(SHOTS, DURATION)).toBe(SHOTS.at(-1)!.id);
  });

  it('jeder Text steht lang genug zum Lesen, und nie stehen zwei Sätze zugleich im Bild', () => {
    const say = SCRIPT.captions.filter(({ kind }) => kind === 'say');
    for (const { lines, from, to = SCRIPT.seconds } of say) {
      const signs = lines.join(' ').length;
      expect(signs, lines.join(' ')).toBeLessThanOrEqual(90);
      expect(to - from, lines.join(' ')).toBeGreaterThanOrEqual(Math.max(2.5, signs / 15));
    }
    for (let time = 0; time < SCRIPT.seconds; time += 0.05) {
      expect(captionsAt(SCRIPT, time).filter((index) => SCRIPT.captions[index]!.kind === 'say').length).toBeLessThanOrEqual(1);
    }
  });

  it('die ruhige Fassung zeigt jeden Text genau einmal und in derselben Reihenfolge', () => {
    expect(SCRIPT.pages.flatMap(({ captions }) => captions)).toEqual(SCRIPT.captions.map((_, index) => index));
    for (const { still } of SCRIPT.pages) expect(still).toBeLessThanOrEqual(DURATION);
    expect(SCRIPT.pages.map((_, page) => pageAt(SCRIPT, page ? SCRIPT.pages[page - 1]!.until! : 0))).toEqual(SCRIPT.pages.map((_, page) => page));
    // Wechselt der Film mittendrin auf Standbilder, steht dort der Text, der gerade zu lesen war.
    for (const [index, { from, to = DURATION }] of SCRIPT.captions.entries()) expect(SCRIPT.pages[pageAt(SCRIPT, (from + to) / 2)]!.captions, SCRIPT.captions[index]!.lines.join(' ')).toContain(index);
  });

  it('während der Geste steht kein Satz im Bild: Wer loslässt, sähe ihn sonst beliebig lange halb eingeblendet', () => {
    for (let time = SCRIPT.gate!.from; time < SCRIPT.gate!.to; time += 0.05) expect(captionsAt(SCRIPT, time)).toEqual([]);
    expect(SCRIPT.gate!.to).toBeGreaterThan(SCRIPT.gate!.from + 2);
  });
});
