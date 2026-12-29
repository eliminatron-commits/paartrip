// Die Seereise aus Sicht der Oberfläche (Kapitel 3, Phase D): Tage auf See, das Boot auf der Karte, die Kurswahl – gespielt über
// die echten Regeln mit der Test-Seereise (scripts/test-voyage.ts: fünf Halte, der erste Tag jedes Halts noch auf See).
import { describe, expect, it } from 'vitest';
import generated from '../../generated/content.json';
import { COURSE, type Course, sail, VOYAGE } from '../../scripts/voyage-journey.ts';
import type { Content, TripChapter } from '../../shared/content-schema.ts';
import { arrival, atSea, contentFor, courseLine, currentLeg, legsOf, placeNoun, routeFor, settle, shipAt, stopStates, type TripRecord } from './trip.ts';

const legs = legsOf(VOYAGE);
const [island, reef] = [VOYAGE.route.stops[1]!, VOYAGE.route.forks![0]!.other];
const names = { a: 'Ada', b: 'Bao' };
const over = (record: Pick<TripRecord, 'done' | 'milestones'>): TripRecord => ({ done: record.done, milestones: record.milestones, ended: true });

describe('Tage auf See', () => {
  it('die erste Aufgabe jedes Halts liegt noch auf See, danach ist das Paar dort', () => {
    const g = sail();
    for (const leg of legs) {
      g.openTask(leg.first);
      expect(currentLeg(g.view(), VOYAGE)?.index).toBe(leg.index);
      expect(atSea(g.view(), VOYAGE), `Aufgabe ${leg.first}`).toBe(true);
      expect(arrival(g.view(), VOYAGE, []), 'noch keine Postkarte').toBeNull();
      // Auch erledigt bleibt sie der Tag auf See, bis die nächste erscheint.
      g.finish();
      expect(atSea(g.view(), VOYAGE), `Aufgabe ${leg.first} erledigt`).toBe(true);
      g.nextDay();
      expect(atSea(g.view(), VOYAGE), `Aufgabe ${leg.first + 1}`).toBe(false);
      expect(arrival(g.view(), VOYAGE, [])?.index).toBe(leg.index);
    }
  });

  it('nach dem Ende der Reise ist niemand mehr auf See', () => {
    const g = sail().openTask(VOYAGE.taskOrder.length + 1);
    expect(atSea(over(g.view()), VOYAGE)).toBe(false);
    expect(stopStates(over(g.view()), VOYAGE)).toEqual(legs.map(() => 'visited'));
  });

  it('auf der Karte: auf See ist der letzte Halt besucht und der nächste angekündigt', () => {
    const g = sail();
    expect(stopStates(g.view(), VOYAGE)).toEqual(['next', 'ahead', 'ahead', 'ahead', 'ahead']);
    g.openTask(2);
    expect(stopStates(g.view(), VOYAGE)).toEqual(['here', 'next', 'ahead', 'ahead', 'ahead']);
    g.openTask(3);
    expect(stopStates(g.view(), VOYAGE)).toEqual(['visited', 'next', 'ahead', 'ahead', 'ahead']);
    g.openTask(4);
    expect(stopStates(g.view(), VOYAGE)).toEqual(['visited', 'here', 'next', 'ahead', 'ahead']);
  });

  it('das Boot rückt vor, wenn das Paar fährt, und liegt sonst im Hafen', () => {
    const g = sail();
    const way = Array.from({ length: VOYAGE.taskOrder.length }, (_, i) => shipAt(g.openTask(i + 1).view(), VOYAGE));
    // Aufgaben 1, 3, 5, 7 und 11 sind Tage auf See: halb auf dem Weg.
    expect(way).toEqual([
      { to: 0, t: 0.5 }, { to: 0, t: 1 },
      { to: 1, t: 0.5 }, { to: 1, t: 1 },
      { to: 2, t: 0.5 }, { to: 2, t: 1 },
      { to: 3, t: 0.5 }, { to: 3, t: 1 }, { to: 3, t: 1 }, { to: 3, t: 1 },
      { to: 4, t: 0.5 }, { to: 4, t: 1 },
    ]);
    expect(shipAt(over(g.view()), VOYAGE)).toEqual({ to: 4, t: 1 });
    expect(shipAt({ done: [], milestones: [], task: null }, VOYAGE)).toEqual({ to: 0, t: 0 });
  });

  it('die Oberfläche spricht vom Boot', () => {
    expect(placeNoun(VOYAGE)).toBe('boat');
  });
});

describe('Kurswahl', () => {
  const fork = VOYAGE.route.forks![0]!;
  const decided = (course: Course) => sail(course).openTask(3);

  it.each<[string, Course, number, 'both' | 'guess' | 'captain', 'a' | 'b' | null]>([
    ['beide dieselbe Insel, auch wenn niemand richtig tippt', { a: [1, 0], b: [1, 0] }, 1, 'both', null],
    ['nur a tippt richtig: a steuert', { a: [0, 1], b: [1, 1] }, 0, 'guess', 'a'],
    ['nur b tippt richtig: b steuert', { a: [0, 0], b: [1, 0] }, 1, 'guess', 'b'],
    ['beide tippen richtig: der Kapitän', { a: [0, 1], b: [1, 0] }, 1, 'captain', 'b'],
    ['keiner tippt richtig: der Kapitän', { a: [1, 1], b: [0, 0] }, 0, 'captain', 'b'],
  ])('%s', (_, course, option, by, helm) => {
    const g = decided(course);
    expect(settle(g.view().done, fork)).toEqual({ option, by, helm });
    // Beide Geräte kommen zum selben Ergebnis, auch später und nach dem Ende.
    for (const record of [g.view('a'), g.view('b'), over(g.view('b'))]) {
      const { route } = routeFor(record, VOYAGE) as TripChapter;
      expect(route.stops[1]!.id).toBe(option === 0 ? island.id : reef.id);
      expect(route.settled).toEqual([{ at: 1, question: COURSE, missed: option === 0 ? reef : island, by, helm }]);
      expect(route.forks).toBeUndefined();
    }
  });

  it('jede Kombination hat ein Ergebnis', () => {
    for (let k = 0; k < 16; k++) {
      const [a0, a1, b0, b1] = [k & 1, (k >> 1) & 1, (k >> 2) & 1, (k >> 3) & 1] as [number, number, number, number];
      const result = settle(decided({ a: [a0, a1], b: [b0, b1] }).view().done, fork)!;
      expect([a0, b0]).toContain(result.option);
      expect(result.by === 'both').toBe(a0 === b0);
    }
  });

  it('vorher ist nichts entschieden – auch nicht, wenn erst einer geantwortet hat', () => {
    const g = sail().openTask(2);
    expect(routeFor(g.view(), VOYAGE)).toBe(VOYAGE);
    g.act('a', { type: 'knowme.submit', taskId: COURSE, own: { kind: 'choice', option: 1 }, guess: { kind: 'choice', option: 1 } });
    expect(routeFor(g.view('a'), VOYAGE)).toBe(VOYAGE);
    expect(routeFor(g.view('b'), VOYAGE)).toBe(VOYAGE);
  });

  it('mit der gewählten Insel kommen ihre Texte; die übrigen Kapitelteile bleiben dieselben', () => {
    const toReef = routeFor(decided({ a: [1, 1], b: [1, 1] }).view(), VOYAGE) as TripChapter;
    const scene = VOYAGE.milestones[1]!;
    expect(toReef.story.find((s) => s.milestone === scene)).toMatchObject(reef.instead!.scene!);
    const [taskId, texts] = Object.entries(reef.instead!.tasks!)[0]!;
    expect(toReef.tasks.find((t) => t.id === taskId)).toMatchObject(texts);
    expect(toReef.tasks.filter((t) => t.id !== taskId)).toEqual(VOYAGE.tasks.filter((t) => t.id !== taskId));
    expect(toReef.story.filter((s) => s.milestone !== scene)).toEqual(VOYAGE.story.filter((s) => s.milestone !== scene));
    expect(toReef.taskOrder).toBe(VOYAGE.taskOrder);
    expect(toReef.rooms).toBe(VOYAGE.rooms);
    // Die erste Insel ist die, für die Szene und Aufgaben geschrieben sind.
    const toIsland = routeFor(decided({ a: [0, 0], b: [0, 0] }).view(), VOYAGE) as TripChapter;
    expect(toIsland.story).toEqual(VOYAGE.story);
    expect(toIsland.tasks).toEqual(VOYAGE.tasks);
  });

  it('ist die Antwort nicht mehr zu lesen, gilt am Halt die erste Insel – die Reise bleibt nie stehen', () => {
    const { done, milestones, task } = decided({ a: [1, 1], b: [1, 1] }).view();
    const lost = { milestones, task, done: done.map((d) => (d.taskId === COURSE ? { ...d, taskId: 'gone' } : d)) };
    expect((routeFor(lost, VOYAGE) as TripChapter).route.stops[1]!.id).toBe(island.id);
  });

  it('derselbe Stand ergibt dasselbe Objekt: Ein Abgleich ohne Neues lässt die Oberfläche in Ruhe', () => {
    const g = decided({ a: [0, 0], b: [0, 0] });
    expect(routeFor(g.view(), VOYAGE)).toBe(routeFor(g.view(), VOYAGE));
    const content: Content = { chapters: [VOYAGE], viTerms: [] };
    expect(contentFor(g.view(), content).chapters[0]).toBe(routeFor(g.view(), VOYAGE));
    expect(contentFor(sail().view(), content)).toBe(content);
    expect(contentFor(null, content)).toBe(content);
  });

  it('nach dem Ende der Reise gilt die Wahl weiter, und die Kapitel 1 und 2 bleiben unberührt', () => {
    const g = decided({ a: [1, 1], b: [1, 1] });
    const { done, milestones, placements } = g.view();
    const real = generated as unknown as Content;
    const number = real.chapters.length + 1;
    const content: Content = { chapters: [...real.chapters, { ...VOYAGE, number }, { ...VOYAGE, number: number + 1 }], viTerms: [] };
    const past = [...real.chapters.map((c) => ({ number: c.number, startedAt: '', endedAt: '', done: [], placements: [], milestones: [] })), { number, startedAt: '', endedAt: '', done, placements, milestones }];
    const resolved = contentFor({ ...sail().view(), chapter: number + 1, past }, content);
    expect((resolved.chapters[number - 1] as TripChapter).route.stops[1]!.id).toBe(reef.id);
    real.chapters.forEach((chapter, i) => expect(resolved.chapters[i]).toBe(chapter));
    // Ohne Kurswahl ist nichts aufzulösen: dasselbe Objekt wie vorher.
    expect(contentFor({ ...g.view(), chapter: 1, past: [] }, real)).toBe(real);
  });

  it('unter der aufgedeckten Frage steht, wer entschieden hat und wohin es geht – sonst nirgends', () => {
    const line = (course: Course) => courseLine(routeFor(decided(course).view(), VOYAGE), COURSE, names);
    expect(line({ a: [1, 1], b: [1, 1] })).toBe('You both want the same. Course set for Test Reef.');
    expect(line({ a: [0, 1], b: [1, 1] })).toBe("Ada saw Bao's answer coming and takes the helm. Course set for Test Island.");
    expect(line({ a: [1, 1], b: [0, 0] })).toBe('You could not agree, and this time Bao is the captain. Course set for Test Island.');
    const chapter = routeFor(decided({ a: [1, 1], b: [1, 1] }).view(), VOYAGE);
    expect(courseLine(chapter, VOYAGE.taskOrder[0]!, names)).toBeNull();
    expect(courseLine(VOYAGE, COURSE, names)).toBeNull();
  });
});
