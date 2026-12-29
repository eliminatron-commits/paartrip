// Wann ein Film kommt und wo er danach liegt – gespielt über die echten Regeln mit der Test-Seereise aus scripts/test-chapter.ts
// (scripts/test-voyage.ts: fünf Halte; Filme nach dem Auftakt, vor der Szene des zweiten Meilensteins und bei der Ankunft an Halt 2 und 3).
// Die Kurswahl spielt autoplay: Es geht nach Test Island. Der Film der anderen Insel (film-reef) darf deshalb nirgends auftauchen.
import { describe, expect, it } from 'vitest';
import generatedNext from '../../generated-next/content.json';
import { VOYAGE_PREFIX } from '../../scripts/test-chapter.ts';
import type { ActionBody } from '../../shared/actions.ts';
import { finishingSteps } from '../../shared/autoplay.ts';
import { type Content, isTrip, toRulesContent, type TripChapter } from '../../shared/content-schema.ts';
import type { HouseView, Slot } from '../../shared/model.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { deriveView } from '../../shared/view.ts';
import { legsOf, routeFor, type TripRecord } from '../lib/trip.ts';
import { filmDue, filmKey, filmOffer, filmsAt, findFilm } from './due.ts';

const next = generatedNext as unknown as Content;
const found = next.chapters.find((c): c is TripChapter => isTrip(c) && c.taskOrder.every((id) => id.startsWith(VOYAGE_PREFIX)));
if (!found) throw new Error('Die Testinhalte enthalten keine Test-Seereise (npm run content:next)');
// Als einziges Kapitel: Das Haus beginnt direkt mit der Reise.
const voyage: TripChapter = { ...found, number: 1 };
const rules = toRulesContent({ chapters: [voyage], viTerms: [] });
const [opening, island, room, cape] = ['film-opening', 'film-island', 'film-room', 'film-cape'].map((id) => `${VOYAGE_PREFIX}${id}`) as [string, string, string, string];

function journey() {
  let day = '2027-03-01';
  const ctx = (): RuleContext => ({ content: rules, now: `${day}T11:00:00.000Z` });
  let n = 0;
  let state = joinHouse(createHouse('house-sea', 'Ada', ctx()), 'Bao', ctx())!;
  const act = (slot: Slot, body: ActionBody) => {
    const applied = applyAction(state, slot, { ...body, id: `sea-action-${String(++n).padStart(4, '0')}`, at: ctx().now } as never, ctx());
    expect(applied.result.outcome, JSON.stringify(body)).toBe('applied');
    state = applied.state;
  };
  const game = {
    finish() {
      for (const step of finishingSteps(state.task!.taskId, rules.chapters[0]!)) act(step.slot, step.action);
    },
    nextDay() {
      day = nextDay(day);
      state = advance(state, ctx());
    },
    /** Spielt, bis Aufgabe Nummer `k` offen ist. */
    openTask(k: number) {
      while (state.done.length < k - 1) {
        game.finish();
        game.nextDay();
      }
    },
    see: (slot: Slot, milestone: number) => act(slot, { type: 'milestone.seen', milestone }),
    view: (you: Slot = 'a'): HouseView => deriveView(state, you, { content: rules, now: ctx().now, pairingCode: 'ABCD2345' }),
  };
  return game;
}

const due = (view: HouseView, shown: string[] = []) => filmDue(view, routeFor(view, voyage), shown.map((id) => filmKey(view, id)), [])?.id ?? null;
const offer = (view: HouseView, seen: string[] = []) => filmOffer(view, routeFor(view, voyage), seen.map((id) => filmKey(view, id)))?.id ?? null;
const shelf = (record: TripRecord) => {
  const chapter = routeFor(record, voyage) as TripChapter;
  return legsOf(chapter).map((leg) => filmsAt(record, chapter, leg).map((film) => film.id));
};

describe('von selbst', () => {
  it('nach dem Auftakt kommt der erste Film, genau einmal je Gerät und Haus', () => {
    const g = journey();
    expect(due(g.view())).toBe(opening);
    expect(due(g.view(), [opening])).toBeNull();
    // Der Merker eines anderen Hauses zählt nicht.
    expect(filmDue(g.view(), voyage, [`other-house:${opening}`], [])?.id).toBe(opening);
  });

  it('nach dem ersten Meilenstein kommt er nicht mehr: Wer sein Gerät neu verbindet, bricht nicht noch einmal auf', () => {
    const g = journey();
    g.openTask(3);
    g.see('a', 2);
    expect(due(g.view())).toBe(island);
    expect(due(g.view(), [island])).toBeNull();
  });

  it('am Halt kommt er mit der ersten Aufgabe, nicht schon am Abend davor, und erst nach der Szene', () => {
    const g = journey();
    g.openTask(2);
    g.finish();
    g.see('a', 2);
    expect(due(g.view(), [opening])).toBeNull();
    g.nextDay();
    expect(due(g.view(), [opening])).toBe(island);
    // Der andere hat die Szene noch vor sich: Bei ihm wartet der Film zur Ankunft.
    expect(due(g.view('b'), [opening])).toBeNull();
  });

  it('vor der Szene eines Meilensteins kommt sein Film, danach nicht mehr', () => {
    const g = journey();
    g.openTask(4);
    expect(due(g.view(), [island])).toBeNull();
    g.finish();
    g.see('a', 2);
    expect(due(g.view(), [island])).toBe(room);
    expect(due(g.view(), [island, room])).toBeNull();
    g.see('a', 4);
    expect(due(g.view(), [island])).toBeNull();
  });

  it('er kommt auch dann davor, wenn das Paar inzwischen schon am nächsten Halt ist', () => {
    const g = journey();
    g.openTask(5);
    g.see('a', 2);
    expect(due(g.view())).toBe(room);
    // Erst die Szene, dann die Ankunft.
    expect(due(g.view(), [room])).toBeNull();
    g.see('a', 4);
    expect(due(g.view(), [room])).toBe(cape);
  });

  it('nach dem Abschied von einem Halt kommt der Film zur Ankunft dort nicht mehr von selbst, Home bietet ihn aber noch an', () => {
    const g = journey();
    g.openTask(4);
    g.see('a', 2);
    expect(due(g.view())).toBe(island);
    g.finish();
    g.see('a', 4);
    expect(due(g.view())).toBeNull();
    expect(offer(g.view())).toBe(island);
  });

  it('eine schon abgeschickte, noch wartende Bestätigung der Szene zählt wie eine angekommene', () => {
    const g = journey();
    g.openTask(4);
    g.finish();
    g.see('a', 2);
    const view = g.view();
    const queued = [{ type: 'milestone.seen', milestone: 4, id: 'queued-0001', at: '2027-03-04T11:00:00.000Z' }] as Parameters<typeof filmDue>[3];
    expect(filmDue(view, voyage, [], queued)?.id).not.toBe(room);
  });
});

describe('auf Home', () => {
  it('steht der erste noch nicht gesehene Film dieses Halts; ist das Paar weitergezogen, steht er nur noch im Tagebuch', () => {
    const g = journey();
    expect(offer(g.view())).toBe(opening);
    expect(offer(g.view(), [opening])).toBeNull();
    g.openTask(4);
    expect(offer(g.view())).toBe(island);
    g.finish();
    expect(offer(g.view(), [island])).toBe(room);
    g.nextDay();
    expect(offer(g.view())).toBe(cape);
  });

  it('ein anderes als das laufende Kapitel bietet nichts an', () => {
    const view = journey().view();
    expect(filmOffer(view, { ...voyage, number: 2 }, [])).toBeNull();
    expect(filmDue(view, { ...voyage, number: 2 }, [], [])).toBeNull();
    for (const chapter of next.chapters.filter((c) => !c.films)) expect(filmDue(view, { ...chapter, number: 1 }, [], [])).toBeNull();
  });
});

describe('im Reisetagebuch', () => {
  it('liegt jeder erreichte Film an seinem Halt; was noch kommt, fehlt', () => {
    const g = journey();
    expect(shelf(g.view())).toEqual([[opening], [], [], [], []]);
    g.openTask(3);
    expect(shelf(g.view())).toEqual([[opening], [island], [], [], []]);
    g.openTask(4);
    g.finish();
    expect(shelf(g.view())).toEqual([[opening], [island, room], [], [], []]);
    g.nextDay();
    expect(shelf(g.view())).toEqual([[opening], [island, room], [cape], [], []]);
  });

  it('nach dem Ende der Reise liegen alle darin', () => {
    const g = journey();
    g.openTask(voyage.taskOrder.length);
    g.finish();
    const { done, milestones } = g.view();
    expect(shelf({ done, milestones, ended: true })).toEqual([[opening], [island, room], [cape], [], []]);
  });

  it('vor der ersten Aufgabe ist keiner da', () => {
    expect(shelf({ done: [], milestones: [], task: null })).toEqual([[], [], [], [], []]);
  });
});

it('ein Film findet sich mit seinem Kapitel wieder, ein unbekannter nicht', () => {
  expect(findFilm(next, room)?.chapter).toBe(found);
  expect(findFilm(next, 'nope')).toBeNull();
});
