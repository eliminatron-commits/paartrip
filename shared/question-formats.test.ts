// Frageformate (Phase 8): wann eine Abgabe passt, wann ein Tipp zählt, und dass vor dem Aufdecken nichts
// beim anderen ankommt – für jede Antwortart. Die Fragen sind die des Testkapitels (scripts/test-chapter.ts),
// hier als einzige Aufgabe eines Kapitels, das sonst Kapitel 1 ist.
import { describe, expect, it } from 'vitest';
import generated from '../generated/content-rules.json';
import { FORMAT_QUESTIONS } from '../scripts/test-chapter.ts';
import type { ActionBody } from './actions.ts';
import type { KnowMeTask, RulesContent } from './content-schema.ts';
import { fits, hit, isFree, isOrder, RANK_ITEMS, SCALE_MAX, SCALE_TOLERANCE, samePlaces } from './knowme.ts';
import type { HouseState, KnowMeAnswer, Slot } from './model.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from './rules.ts';
import { deriveView } from './view.ts';

const base = generated as unknown as RulesContent;
const NOW = '2027-01-04T11:00:00.000Z';
const question = (kind: string): KnowMeTask => {
  const found = FORMAT_QUESTIONS.find((q) => q.id.endsWith(`knowme-${kind}`));
  if (!found) throw new Error(`keine Testfrage ${kind}`);
  return found;
};
const [EITHER, WHO, SCALE, RANK, SENTENCE] = (['either', 'who', 'scale', 'rank', 'sentence'] as const).map(question) as [KnowMeTask, KnowMeTask, KnowMeTask, KnowMeTask, KnowMeTask];

/** Ein Haus, dessen einzige Aufgabe `spec` ist – sie ist offen. */
function withQuestion(spec: KnowMeTask) {
  const chapter = { ...base.chapters[0]!, taskOrder: [spec.id], tasks: [spec] };
  const ctx: RuleContext = { content: { ...base, chapters: [chapter] }, now: NOW };
  const state = advance(joinHouse(createHouse('house-q', 'Ada', ctx), 'Bao', ctx)!, ctx);
  expect(state.task?.taskId).toBe(spec.id);
  let n = 0;
  const act = (s: HouseState, slot: Slot, body: ActionBody) => applyAction(s, slot, { ...body, id: `formats-${String(++n).padStart(4, '0')}`, at: NOW } as never, ctx);
  const submit = (s: HouseState, slot: Slot, own: KnowMeAnswer, guess: KnowMeAnswer) => act(s, slot, { type: 'knowme.submit', taskId: spec.id, own, guess });
  /** Beide geben ab; liefert den Stand danach. */
  const both = (a: [KnowMeAnswer, KnowMeAnswer], b: [KnowMeAnswer, KnowMeAnswer]): HouseState => {
    const first = submit(state, 'a', ...a);
    expect(first.result.outcome).toBe('applied');
    const second = submit(first.state, 'b', ...b);
    expect(second.result.outcome).toBe('applied');
    return second.state;
  };
  return { ctx, state, act, submit, both };
}

const hearts = (state: HouseState): Slot[] => {
  const last = state.done.at(-1)!.progress;
  if (last.type !== 'knowme') throw new Error('erwartet: Frage');
  return [...last.hearts].sort();
};

const who = (pick: Slot | 'both'): KnowMeAnswer => ({ kind: 'who', who: pick });
const scale = (value: number): KnowMeAnswer => ({ kind: 'scale', value });
const rank = (...order: number[]): KnowMeAnswer => ({ kind: 'rank', order });
const text = (value: string): KnowMeAnswer => ({ kind: 'text', text: value });
const choice = (option: number): KnowMeAnswer => ({ kind: 'choice', option });

describe('Antwortarten (shared/knowme.ts)', () => {
  it('frei getippt sind nur Text und Satz', () => {
    expect(FORMAT_QUESTIONS.filter((q) => isFree(q.answer)).map((q) => q.answer.kind)).toEqual(['sentence']);
    expect(isFree({ kind: 'text', maxLength: 40 })).toBe(true);
  });

  it('eine Rangliste ist jede Position genau einmal', () => {
    expect(isOrder([2, 0, 3, 1], 4)).toBe(true);
    for (const bad of [[0, 1, 2], [0, 1, 2, 3, 0], [0, 0, 1, 2], [0, 1, 2, 4], [-1, 0, 1, 2], [0.5, 1, 2, 3]]) expect(isOrder(bad, 4), JSON.stringify(bad)).toBe(false);
  });

  it('samePlaces zählt Dinge am selben Platz', () => {
    expect(samePlaces([0, 1, 2, 3], [0, 1, 2, 3])).toBe(4);
    expect(samePlaces([0, 1, 2, 3], [1, 0, 2, 3])).toBe(2);
    expect(samePlaces([0, 1, 2, 3], [1, 2, 3, 0])).toBe(0);
  });

  it('Skala: bis 1 daneben zählt, 2 daneben nicht – in beide Richtungen und an den Enden', () => {
    expect(SCALE_TOLERANCE).toBe(1);
    for (const own of [1, 5, SCALE_MAX]) {
      for (let guess = 1; guess <= SCALE_MAX; guess++) {
        expect(hit(scale(guess), scale(own)), `Tipp ${guess} auf ${own}`).toBe(Math.abs(guess - own) <= 1);
      }
    }
  });

  it('Rangliste: es zählt allein Platz 1', () => {
    expect(hit(rank(1, 0, 2, 3), rank(1, 3, 0, 2))).toBe(true);
    // Drei Plätze stimmen, nur Platz 1 nicht: kein Herz.
    expect(hit(rank(0, 1, 2, 3), rank(3, 1, 2, 0))).toBe(false);
  });

  it('verschiedene Arten treffen nie, frei getippte vergleicht niemand automatisch', () => {
    expect(hit(text('Tea'), text('Tea'))).toBe(false);
    expect(hit(choice(1), scale(1))).toBe(false);
    expect(hit(who('a'), who('a'))).toBe(true);
    expect(hit(who('both'), who('a'))).toBe(false);
  });

  it('fits nimmt genau, was zur Antwortart passt', () => {
    const cases: [KnowMeTask, KnowMeAnswer, boolean][] = [
      [EITHER, choice(1), true],
      [EITHER, choice(2), false],
      [WHO, who('both'), true],
      [WHO, { kind: 'who', who: 'c' } as unknown as KnowMeAnswer, false],
      [WHO, choice(0), false],
      [SCALE, scale(1), true],
      [SCALE, scale(SCALE_MAX), true],
      [SCALE, scale(0), false],
      [SCALE, scale(SCALE_MAX + 1), false],
      [SCALE, scale(4.5), false],
      [RANK, rank(3, 2, 1, 0), true],
      [RANK, rank(0, 1, 2), false],
      [RANK, rank(0, 1, 1, 2), false],
      [RANK, choice(0), false],
      [SENTENCE, text('a long walk'), true],
      [SENTENCE, text('x'.repeat(81)), false],
      [SENTENCE, who('a'), false],
    ];
    for (const [spec, answer, expected] of cases) expect(fits(spec.answer, answer), `${spec.answer.kind}: ${JSON.stringify(answer)}`).toBe(expected);
    expect(RANK.answer.kind === 'rank' && RANK.answer.items.length).toBe(RANK_ITEMS);
  });
});

describe('Herzen über die Regeln', () => {
  it('Dies oder das: gleiche Antwort', () => {
    const g = withQuestion(EITHER);
    expect(hearts(g.both([choice(0), choice(1)], [choice(1), choice(1)]))).toEqual(['a']);
  });

  it('Wer von uns: der getippte Spieler oder "beide" muss stimmen', () => {
    const g = withQuestion(WHO);
    // a meint b, b meint beide. a tippt "beide" (stimmt), b tippt "a" (stimmt nicht).
    expect(hearts(g.both([who('b'), who('both')], [who('both'), who('a')]))).toEqual(['a']);
    expect(hearts(g.both([who('a'), who('a')], [who('a'), who('a')]))).toEqual(['a', 'b']);
  });

  it('Skala: bis 1 daneben', () => {
    const g = withQuestion(SCALE);
    // a sagt 3, b sagt 8. a tippt 9 (1 daneben), b tippt 5 (2 daneben).
    expect(hearts(g.both([scale(3), scale(9)], [scale(8), scale(5)]))).toEqual(['a']);
  });

  it('Rangliste: Platz 1 – zwei gleiche Plätze ohne Platz 1 reichen nicht', () => {
    const g = withQuestion(RANK);
    // a: 2,0,1,3; b: 1,3,0,2. a tippt 1,0,2,3 (nur Platz 1 stimmt); b tippt 0,2,1,3 (Plätze 3 und 4 stimmen, Platz 1 nicht).
    expect(samePlaces([2, 0, 1, 3], [0, 2, 1, 3])).toBe(2);
    expect(hearts(g.both([rank(2, 0, 1, 3), rank(1, 0, 2, 3)], [rank(1, 3, 0, 2), rank(0, 2, 1, 3)]))).toEqual(['a']);
  });

  it('Satz vollenden: kein Herz von selbst, wer geantwortet hat, entscheidet über den Tipp', () => {
    const g = withQuestion(SENTENCE);
    const done = g.both([text('coffee in bed'), text('a walk')], [text('a walk'), text('coffee')]);
    expect(hearts(done)).toEqual([]);
    const judged = g.act(done, 'a', { type: 'knowme.judge', taskId: SENTENCE.id, counts: true });
    expect(judged.result.outcome).toBe('applied');
    expect(hearts(judged.state)).toEqual(['b']);
  });

  it('knowme.judge gilt nur für frei getippte Arten', () => {
    for (const spec of [EITHER, WHO, SCALE, RANK]) {
      const g = withQuestion(spec);
      const answers: Record<string, KnowMeAnswer> = { choice: choice(0), who: who('a'), scale: scale(5), rank: rank(0, 1, 2, 3) };
      const answer = answers[spec.answer.kind]!;
      const done = g.both([answer, answer], [answer, answer]);
      expect(g.act(done, 'a', { type: 'knowme.judge', taskId: spec.id, counts: true }).result, spec.answer.kind).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
    }
  });
});

describe('Abgaben, die nicht zur Frage passen', () => {
  it('werden abgelehnt, und der Stand bleibt, wie er war', () => {
    const wrong: [KnowMeTask, KnowMeAnswer][] = [
      [WHO, choice(0)],
      [SCALE, scale(0)],
      [SCALE, scale(11)],
      [RANK, rank(0, 1, 2)],
      [RANK, rank(0, 0, 1, 2)],
      [SENTENCE, text('x'.repeat(81))],
      [EITHER, choice(2)],
    ];
    for (const [spec, bad] of wrong) {
      const g = withQuestion(spec);
      const good: Record<string, KnowMeAnswer> = { choice: choice(0), who: who('a'), scale: scale(5), rank: rank(0, 1, 2, 3), sentence: text('ok') };
      const fine = good[spec.answer.kind]!;
      for (const [own, guess] of [
        [bad, fine],
        [fine, bad],
      ] as const) {
        const result = g.submit(g.state, 'a', own, guess);
        expect(result.result, `${spec.answer.kind}: ${JSON.stringify(bad)}`).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
        expect(result.state).toBe(g.state);
      }
    }
  });
});

describe('Geheimhaltung vor dem Aufdecken', () => {
  const sample: Record<string, [KnowMeAnswer, KnowMeAnswer]> = {
    choice: [choice(1), choice(0)],
    who: [who('both'), who('b')],
    scale: [scale(9), scale(2)],
    rank: [rank(3, 1, 0, 2), rank(2, 3, 1, 0)],
    sentence: [text('Pancakes with lime'), text('A slow walk')],
  };

  for (const spec of FORMAT_QUESTIONS) {
    it(`${spec.answer.kind}${spec.answer.kind === 'choice' ? ' (Dies oder das)' : ''}: b erfährt nur, dass a abgegeben hat`, () => {
      const g = withQuestion(spec);
      const [own, guess] = sample[spec.answer.kind]!;
      const after = g.submit(g.state, 'a', own, guess);
      expect(after.result.outcome).toBe('applied');
      const forB = deriveView(after.state, 'b', { ...g.ctx, pairingCode: 'ABCD2345' });
      expect(forB.task?.progress).toEqual({ type: 'knowme', mine: null, theirsSubmitted: true, theirs: null, hearts: [], judged: [] });
      expect(JSON.stringify(forB)).not.toContain(JSON.stringify(own));
      expect(JSON.stringify(forB)).not.toContain(JSON.stringify(guess));
      // a selbst sieht die eigene Abgabe, Feld für Feld.
      const forA = deriveView(after.state, 'a', { ...g.ctx, pairingCode: 'ABCD2345' });
      expect(forA.task?.progress).toMatchObject({ mine: { own, guess }, theirs: null });
    });
  }
});
