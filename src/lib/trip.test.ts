// Die Reise aus Sicht der Oberfläche (Phase 10): Halte, Ankunft, Route, Tagebuch und Postkarten – gespielt über die
// echten Regeln mit der Test-Reise aus scripts/test-chapter.ts (12 Halte zu je zwei Aufgaben).
import { describe, expect, it } from 'vitest';
import type { ActionBody } from '../../shared/actions.ts';
import { finishingSteps } from '../../shared/autoplay.ts';
import generatedNext from '../../generated-next/content.json';
import { TRIP_PREFIX } from '../../scripts/test-chapter.ts';
import { type Chapter, type Content, isTrip, toRulesContent, type TripChapter } from '../../shared/content-schema.ts';
import type { HouseState, HouseView, Slot } from '../../shared/model.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { deriveView } from '../../shared/view.ts';
import { namesOf } from './house.ts';
import { arrival, arrivedCount, currentLeg, ferrySide, journalPage, legEndingAt, legsOf, nameInText, partingLine, placeNoun, position, postcardKey, stopStates, type TripRecord } from './trip.ts';

const next = generatedNext as unknown as Content;
// Die Test-Reise erkennt man an ihrem Präfix: Vor ihr steht die echte Reise (Kapitel 2) mit 60 Aufgaben.
const found = next.chapters.find((c): c is TripChapter => isTrip(c) && c.taskOrder.every((id) => id.startsWith(TRIP_PREFIX)));
if (!found) throw new Error('Die Testinhalte enthalten keine Test-Reise (npm run content:next)');
// Als einziges Kapitel: Das Haus beginnt direkt mit der Reise.
const trip: TripChapter = { ...found, number: 1 };
const house = next.chapters[0] as Chapter;
const rules = toRulesContent({ chapters: [trip], viTerms: [] });
const legs = legsOf(trip);
const seaId = trip.route.maps.find((m) => m.ferry)!.id;

/** Spielt die Reise über die echten Regeln, eine Aufgabe je Tag. */
function journey() {
  let day = '2027-03-01';
  const ctx = (): RuleContext => ({ content: rules, now: `${day}T11:00:00.000Z` });
  let n = 0;
  let state = joinHouse(createHouse('house-trip', 'Ada', ctx()), 'Bao', ctx())!;
  const act = (slot: Slot, body: ActionBody) => {
    const applied = applyAction(state, slot, { ...body, id: `trip-action-${String(++n).padStart(4, '0')}`, at: ctx().now } as never, ctx());
    expect(applied.result.outcome, JSON.stringify(body)).toBe('applied');
    state = applied.state;
  };
  return {
    get state(): HouseState {
      return state;
    },
    act,
    /** Erledigt die laufende Aufgabe (ohne `skip`: alle Schritte) und geht zum nächsten Tag. */
    finish(skip: Slot[] = []) {
      for (const step of finishingSteps(state.task!.taskId, rules.chapters[0]!)) if (!skip.includes(step.slot)) act(step.slot, step.action);
    },
    nextDay() {
      day = nextDay(day);
      state = advance(state, ctx());
    },
    /** Spielt, bis Aufgabe Nummer `k` (ab 1) offen ist. */
    openTask(k: number) {
      while (state.done.length < k - 1) {
        this.finish();
        this.nextDay();
      }
    },
    view(you: Slot = 'a'): HouseView {
      return deriveView(state, you, { content: rules, now: ctx().now, pairingCode: 'ABCD2345' });
    },
  };
}

const names = namesOf({ a: { name: 'Ada', joinedAt: '' }, b: { name: 'Bao', joinedAt: '' } });

describe('Halte', () => {
  it('je Meilenstein ein Halt; Halt i umfasst die Aufgaben nach Meilenstein i − 1 bis Meilenstein i', () => {
    expect(legs).toHaveLength(trip.route.stops.length);
    expect(legs.map((l) => [l.first, l.last])).toEqual(trip.milestones.map((m, i) => [(trip.milestones[i - 1] ?? 0) + 1, m]));
    expect(legs.map((l) => l.stop.id)).toEqual(trip.route.stops.map((s) => s.id));
  });

  it('bei Meilensteinen 3, 5 und 9 umfassen die Halte die Aufgaben 1–3, 4–5 und 6–9', () => {
    // Erfundene Reise mit ungleichen Abständen; die Erwartung steht wörtlich da, nicht aus derselben Rechnung.
    const odd = { ...trip, milestones: [3, 5, 9], route: { ...trip.route, stops: trip.route.stops.slice(0, 3) } };
    expect(legsOf(odd).map((l) => [l.index, l.first, l.last])).toEqual([
      [0, 1, 3],
      [1, 4, 5],
      [2, 6, 9],
    ]);
    expect(legsOf(odd).map((l) => l.stop.id)).toEqual(trip.route.stops.slice(0, 3).map((s) => s.id));
  });

  it('angekommen ist man mit der ersten Aufgabe eines Halts; eine erledigte, stehende Aufgabe hält einen am alten Halt', () => {
    const g = journey();
    expect(position(g.view())).toBe(1);
    expect(currentLeg(g.view(), trip)?.index).toBe(0);
    g.finish();
    g.nextDay();
    g.finish();
    // Die zweite Aufgabe ist erledigt und bleibt bis morgen stehen: noch der erste Halt.
    expect(g.view().task?.completedAt).not.toBeNull();
    expect(currentLeg(g.view(), trip)?.index).toBe(0);
    g.nextDay();
    expect(g.view().done).toHaveLength(2);
    expect(currentLeg(g.view(), trip)?.index).toBe(1);
    expect(arrivedCount(g.view(), trip)).toBe(2);
  });

  it('vor der ersten Aufgabe ist kein Halt erreicht, eine abgeschlossene Reise ist ganz gefahren', () => {
    const before: TripRecord = { done: [], milestones: [], task: null };
    expect(arrivedCount(before, trip)).toBe(0);
    expect(currentLeg(before, trip)).toBeNull();
    const ended: TripRecord = { done: [], milestones: [], ended: true };
    expect(arrivedCount(ended, trip)).toBe(legs.length);
    expect(currentLeg(ended, trip)?.index).toBe(legs.length - 1);
    expect(new Set(stopStates(ended, trip))).toEqual(new Set(['visited']));
  });

  it('auf der Karte: besucht, hier, der nächste mit Namen, der Rest als Überraschung', () => {
    const g = journey();
    expect(stopStates(g.view(), trip)).toEqual(legs.map((_, i) => (i === 0 ? 'here' : i === 1 ? 'next' : 'ahead')));
    g.openTask(legs[2]!.first);
    expect(stopStates(g.view(), trip).slice(0, 5)).toEqual(['visited', 'visited', 'here', 'next', 'ahead']);
  });

  it('das Schiff liegt bis zur Ankunft auf der Karte hinter dem Meer am Ausgangshafen', () => {
    const crossing = legs.findIndex((leg, i) => i > 0 && leg.stop.map !== legs[i - 1]!.stop.map);
    expect(crossing).toBeGreaterThan(0);
    const g = journey();
    g.openTask(legs[crossing - 1]!.last);
    expect(ferrySide(g.view(), trip, seaId)).toBe('from');
    g.finish();
    g.nextDay();
    expect(currentLeg(g.view(), trip)?.index).toBe(crossing);
    expect(ferrySide(g.view(), trip, seaId)).toBe('to');
  });
});

describe('Reisetagebuch', () => {
  it('eine Seite zeigt Fotos, Notizen und aufgedeckte Fragen des Halts, die Szene erst ab seinem Meilenstein', () => {
    const g = journey();
    g.finish();
    const half = journalPage(g.view(), trip, legs[0]!, names, 'a');
    expect(half.items.map((i) => i.kind)).toEqual(['shared']);
    expect(half.scene).toBeNull();
    g.nextDay();
    g.finish();
    const page = journalPage(g.view(), trip, legs[0]!, names, 'a');
    expect(page.items.map((i) => i.kind)).toEqual(['shared', 'question']);
    const [first, second] = page.items;
    const shared = first?.kind === 'shared' ? first.shared : null;
    // Beide Beiträge, der eigene zuerst, je mit Foto.
    expect(shared?.entries.map((e) => [e.slot, e.photo !== null])).toEqual([['a', true], ['b', true]]);
    const question = second?.kind === 'question' ? second.memory : null;
    expect(question?.answers.a).not.toBe('');
    expect(question?.answers.b).not.toBe('');
    expect(page.scene?.milestone).toBe(legs[0]!.last);
    expect(page.days?.from).toBe(g.view().done[0]!.completedAt);
    expect(page.days?.to).toBe(g.view().done[1]!.completedAt);
  });

  it('Rätsel und Aufgaben im echten Leben stehen nicht im Tagebuch', () => {
    const g = journey();
    g.openTask(legs.at(-1)!.last + 1);
    const types = (taskIds: string[]) => taskIds.map((id) => trip.tasks.find((t) => t.id === id)!.type);
    const all = legs.flatMap((leg) => journalPage(g.view(), trip, leg, names, 'a').items);
    expect(new Set(types(all.map((i) => g.view().done[i.n - 1]!.taskId)))).toEqual(new Set(['share', 'knowme']));
    // Es gab sie aber: Sonst belegte der Test nichts.
    expect(new Set(types(g.view().done.map((d) => d.taskId)))).toEqual(new Set(['share', 'knowme', 'puzzle', 'reallife']));
  });

  it('die laufende Aufgabe steht nie im Tagebuch – weder die eigene Abgabe noch die des anderen', () => {
    const g = journey();
    // Foto-Aufgabe für beide: Nur b hat abgegeben.
    g.finish(['a']);
    const forA = g.view('a');
    expect(forA.task?.completedAt).toBeNull();
    const pageA = journalPage(forA, trip, legs[0]!, names, 'a');
    expect(pageA.items).toEqual([]);
    const theirPhoto = g.state.task?.progress.type === 'share' ? g.state.task.progress.entries.b?.photo?.id : undefined;
    expect(theirPhoto).toBeTruthy();
    expect(JSON.stringify(pageA)).not.toContain(theirPhoto!);
    // Und b sieht auf seiner Seite auch die eigene Abgabe noch nicht.
    expect(journalPage(g.view('b'), trip, legs[0]!, names, 'b').items).toEqual([]);
  });

  it('was die Inhalte nicht kennen, wird übergangen', () => {
    const g = journey();
    g.finish();
    const view = g.view();
    const gone: TripChapter = { ...trip, tasks: trip.tasks.filter((t) => t.id !== view.done[0]!.taskId) };
    expect(journalPage(view, gone, legs[0]!, names, 'a').items).toEqual([]);
  });
});

describe('Postkarten', () => {
  it('Home weist nur auf die Postkarte des aktuellen Halts hin, bis dieses Gerät sie geöffnet hat', () => {
    const g = journey();
    const start = g.view();
    expect(arrival(start, trip, [])?.index).toBe(0);
    const hamburg = postcardKey(start, trip, legs[0]!.stop);
    expect(arrival(start, trip, [hamburg])).toBeNull();
    g.openTask(legs[1]!.first);
    // Am zweiten Halt zählt nur noch dessen Postkarte – die ungeöffnete erste kommt nicht wieder.
    expect(arrival(g.view(), trip, [])?.index).toBe(1);
    expect(arrival(g.view(), trip, [postcardKey(g.view(), trip, legs[1]!.stop)])).toBeNull();
  });

  it('der Merker gilt je Haus und Kapitel; ein Haus-Kapitel hat keine Postkarten', () => {
    const view = journey().view();
    const key = postcardKey(view, trip, legs[0]!.stop);
    expect(key).toContain(view.houseId);
    expect(postcardKey({ houseId: 'other' }, trip, legs[0]!.stop)).not.toBe(key);
    expect(postcardKey(view, { number: 2 }, legs[0]!.stop)).not.toBe(key);
    expect(arrival({ ...view, chapter: house.number }, house, [])).toBeNull();
  });
});

describe('Wörter und Szenen', () => {
  it('die Oberfläche spricht im Bus vom Bus, im Haus vom Haus', () => {
    // Über der Szene am Ende eines Halts steht ein Abschied; am letzten ist das Paar am Ziel.
    const legs = legsOf(trip);
    for (const leg of legs.slice(0, -1)) expect(partingLine(trip, leg)).toBe(`Farewell, ${leg.stop.name}`);
    expect(partingLine(trip, legs.at(-1)!)).toBe(`Journey's end: ${legs.at(-1)!.stop.name}`);
    // Mitten im Satz heißt mancher Halt anders ("from the Alps"), die übrigen wie auf der Karte.
    expect(nameInText({ name: 'Alps', nameInText: 'the Alps' })).toBe('the Alps');
    expect(nameInText({ name: 'Kyoto' })).toBe('Kyoto');
    expect(placeNoun(trip)).toBe('bus');
    expect(placeNoun(house)).toBe('house');
  });

  it('am Meilenstein endet ein Halt – im Haus keiner', () => {
    expect(legEndingAt(trip, legs[1]!.last)?.stop.id).toBe(legs[1]!.stop.id);
    expect(legEndingAt(trip, legs[1]!.first)).toBeNull();
    expect(legEndingAt(house, house.milestones[0]!)).toBeNull();
  });
});
