// Das Drehbuch eines Films: Was nicht stimmt, bricht den Bau der Inhalte ab.
import { describe, expect, it } from 'vitest';
import generatedNext from '../generated-next/content.json';
import testFilm from '../scripts/test-film.json';
import { checkContent, type Content, contentSchema, toRulesContent } from './content-schema.ts';
import { filmFileSchema, type FilmScript } from './film-script.ts';

const film = (change?: (script: FilmScript) => void): FilmScript => {
  const script = structuredClone(testFilm) as unknown as FilmScript;
  change?.(script);
  return script;
};
const problems = (change: (script: FilmScript) => void): string[] => {
  const result = filmFileSchema.safeParse(film(change));
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('Drehbuch', () => {
  it('das stimmige Beispiel besteht, auch ohne Geste und ohne Geräusche', () => {
    expect(problems(() => {})).toEqual([]);
    expect(problems((s) => { delete s.gate; s.loops = {}; s.cues = []; })).toEqual([]);
  });

  it.each<[string, string, (s: FilmScript) => void]>([
    ['ein Satz, der zu kurz steht', 'steht zu kurz zum Lesen', (s) => { s.captions[0]!.to = s.captions[0]!.from + 1; }],
    ['ein Satz, der zu lang ist', 'ist länger als 90 Zeichen', (s) => { s.captions[0]!.lines = ['x'.repeat(91)]; }],
    ['zwei Sätze zugleich', 'stehen gleichzeitig im Bild', (s) => { s.captions[0]!.to = s.captions[1]!.from + 1; }],
    ['Text während der Geste', 'steht während der Geste im Bild', (s) => { s.captions[3]!.to = s.gate!.from + 0.5; }],
    ['Text hinter dem Ende', 'liegt nicht im Film', (s) => { s.captions.at(-1)!.to = s.seconds + 1; }],
    ['Texte in falscher Reihenfolge', 'beginnt vor dem Text davor', (s) => { s.captions.reverse(); }],
    ['ein Text, den die ruhige Fassung vergisst', 'nicht jeden Text genau einmal', (s) => { s.pages[1]!.captions = []; }],
    ['ein Text, der dort doppelt steht', 'nicht jeden Text genau einmal', (s) => { s.pages[1]!.captions = [1, 1]; }],
    ['ein Text auf der Seite einer anderen Zeit', 'steht nicht auf der Seite', (s) => { s.pages[0]!.until = 3.2; }],
    ['eine letzte Seite mit Ende', 'die letzte Seite hat kein `until`', (s) => { s.pages.at(-1)!.until = 60; }],
    ['eine Seite ohne Ende', 'braucht `until`', (s) => { delete s.pages[0]!.until; }],
    ['Seiten in falscher Reihenfolge', 'nicht aufsteigend', (s) => { s.pages[1]!.until = 1; }],
    ['ein Standbild hinter dem Ende', 'das Standbild liegt hinter dem Film', (s) => { s.pages[0]!.still = s.seconds + 1; }],
    ['eine Geste, die vor ihrem Anfang endet', 'die Geste liegt nicht im Film', (s) => { s.gate!.to = s.gate!.from; }],
    ['ein Geräusch, dessen Zeiten springen', 'Geräusch "waves"', (s) => { s.loops.waves!.reverse(); }],
    ['ein Klang hinter dem Ende', 'Klang "bell"', (s) => { s.cues[0]!.at = s.seconds + 1; }],
  ])('lehnt ab: %s', (_name, message, change) => {
    expect(problems(change).join('\n')).toContain(message);
  });

  it('lehnt Unbekanntes ab: Felder, Anlässe, Lieder, Klänge, Längen', () => {
    for (const change of [
      (s: FilmScript) => Object.assign(s, { extra: 1 }),
      (s: FilmScript) => Object.assign(s, { when: { at: 'later' } }),
      (s: FilmScript) => Object.assign(s, { when: { at: 'arrive' } }),
      (s: FilmScript) => Object.assign(s.music, { track: 'jazz' }),
      (s: FilmScript) => Object.assign(s.cues[0]!, { cue: 'meow' }),
      (s: FilmScript) => { s.seconds = 90; },
    ]) expect(filmFileSchema.safeParse(film(change)).success).toBe(false);
  });
});

describe('Filme im Kapitel', () => {
  const next = generatedNext as unknown as Content;
  const at = next.chapters.findIndex((c) => c.films);
  const changed = (change: (chapter: Content['chapters'][number], content: Content) => void): string => {
    const content = structuredClone(next);
    change(content.chapters[at]!, content);
    return checkContent(content).join('\n');
  };

  it('die Test-Seereise hat zu jedem Anlass einen Film und besteht Schema und Bezugsprüfung', () => {
    expect(new Set(next.chapters[at]!.films!.map(({ when }) => when.at))).toEqual(new Set(['opening', 'arrive', 'milestone']));
    expect(contentSchema.safeParse(next).success).toBe(true);
    expect(changed(() => {})).toBe('');
  });

  it('meldet Halte und Meilensteine, die es nicht gibt', () => {
    expect(changed((c) => { c.films![1]!.when = { at: 'arrive', stop: 'atlantis' }; })).toContain('den Halt "atlantis" gibt es nicht');
    expect(changed((c) => { c.films![1]!.when = { at: 'milestone', milestone: 5 }; })).toContain('unbekannten Meilenstein 5');
  });

  it('meldet zwei Filme am selben Anlass, doppelte ids und Filme in einem Haus-Kapitel', () => {
    expect(changed((c) => { c.films![1]!.when = { at: 'opening' }; })).toContain('zwei Filme am selben Anlass');
    expect(changed((c) => { c.films![1]!.id = c.films![0]!.id; })).toContain(`Film "${next.chapters[at]!.films![0]!.id}" doppelt`);
    expect(changed((c, content) => { content.chapters[0]!.films = [c.films!.pop()!]; })).toContain('Filme gibt es nur auf einer Reise');
  });

  it('meldet Vietnamesisches, das in keinem Begriff der Liste vorkommt: den Untertitel ganz, sonst jedes Wort', () => {
    expect(changed((c) => { c.films![0]!.captions.at(-1)!.lines = ['Về nhà']; })).toContain('Về nhà');
    expect(changed((c) => { c.films![0]!.captions[0]!.lines = ['One more quẩy.']; })).toContain('das Wort "quẩy"');
  });

  it('der Worker bekommt sie nicht', () => {
    for (const chapter of toRulesContent(next).chapters) expect(chapter).not.toHaveProperty('films');
  });
});
