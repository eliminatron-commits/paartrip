// Kapitel 2 (die Reise im Campingbus) in vielen Häusern durchgespielt, nur mit den Regeln: jede dritte erledigte
// Aufgabe bringt einen Bauzug (3, 6, …, 60), die Dekostücke liegen an ihren Meilensteinen. Wie der Abschnitt "im ganzen
// Kapitel" in rules.test.ts für Kapitel 1 – nur dass hier `build.every` gilt und Wählende wie Platzierende verschieden
// spielen: Es muss jeder Bauzug ein Stück bringen und jedes Dekostück seinen Platz finden (P11-06).
import { describe, expect, it } from 'vitest';
import generated from '../generated/content-rules.json';
import type { Action, ActionBody } from './actions.ts';
import type { RulesChapter, RulesContent } from './content-schema.ts';
import { type DoneTask, type HouseState, otherSlot, type Slot } from './model.ts';
import { applyAction, buildEvery, completeTask, createHouse, joinHouse, moveSpotsFor, placeSpotsFor, type RuleContext, unplacedDeco } from './rules.ts';

const chapter = (generated as unknown as RulesContent).chapters.find((c) => c.number === 2)!;
/** Nur Kapitel 2, als erstes Kapitel: Ein neues Haus beginnt damit, samt seinen festen Gutscheinen. */
const content: RulesContent = { chapters: [chapter] };
const ctx: RuleContext = { content, now: '2027-02-10T10:00:00.000Z' };

const piece = (id: string) => chapter.pieces.find((p) => p.id === id)!;
const decos = chapter.pieces.filter((p) => p.milestone !== undefined);
const every = buildEvery(chapter);
/** Die Nummern der Bauzüge: jede `every`-te Aufgabe. */
const turnNumbers = chapter.taskOrder.map((_, i) => i + 1).filter((n) => n % every === 0);

let counter = 0;
function act(body: ActionBody): Action {
  counter += 1;
  return { ...body, id: `action-${String(counter).padStart(5, '0')}`, at: ctx.now } as Action;
}

function play(state: HouseState, slot: Slot, body: ActionBody): HouseState {
  const applied = applyAction(state, slot, act(body), ctx);
  expect(applied.result, JSON.stringify(body)).toMatchObject({ outcome: 'applied' });
  return applied.state;
}

function paired(id: string): HouseState {
  const state = joinHouse(createHouse(id, 'Ada', ctx), 'Bao', ctx);
  if (!state) throw new Error('Beitritt fehlgeschlagen');
  return state;
}

/** Erledigt `count` Aufgaben über `completeTask` – denselben Weg, den jede echte Aufgabe am Ende nimmt. */
function complete(state: HouseState, count: number): HouseState {
  for (let i = 0; i < count; i++) {
    const done: DoneTask = { taskId: `task-${state.done.length + 1}`, completedAt: ctx.now, progress: { type: 'puzzle', solvedBy: 'a' } };
    state = completeTask(state, done, ctx).state;
  }
  return state;
}

type Pick = (offer: string[], turn: number) => string;
/** Wer wählt, nimmt möglichst ein Stück, das auf eine Platzart von `rival` passt – so wird es dort am schnellsten eng. */
const crowding =
  (rival: { fits: string[] }): Pick =>
  (offer) =>
    offer.find((id) => piece(id).fits.some((kind) => rival.fits.includes(kind))) ?? offer[0]!;
const choosers: [string, Pick][] = [
  ['wer wählt, nimmt das erste Angebot', (offer) => offer[0]!],
  ['wer wählt, nimmt reihum ein anderes', (offer, turn) => offer[turn % offer.length]!],
  ...decos.map((deco): [string, Pick] => [`wer wählt, macht es für ${deco.id} eng`, crowding(deco)]),
];

/**
 * Wohin der Platzierende das Stück stellt: der erste, der letzte oder – gibt es Stücke für mehrere Platzarten –
 * reihum auf die jeweils andere Art. Bei Stücken für nur eine Art laufen alle drei auf einen Platz derselben Art hinaus.
 */
type RulesSpot = RulesChapter['rooms'][number]['spots'][number];
type Place = (spots: RulesSpot[], turn: number) => RulesSpot;
const placers: Place[] = [
  (spots) => spots[0]!,
  (spots) => spots.at(-1)!,
  (spots, turn) => {
    const kinds = [...new Set(spots.map((s) => s.kind))];
    const kind = kinds[turn % kinds.length]!;
    return spots.find((s) => s.kind === kind)!;
  },
];

/**
 * Spielt das ganze Kapitel nur mit den Regeln: jeden Bauzug, die Dekostücke sofort (`decoAtOnce`) oder erst zum
 * Schluss; mit `gifted` liegt an jedem freien Meilenstein ein geheimer Gutschein statt des Dekostücks.
 */
function playChapter(id: string, pick: Pick, place: Place, decoAtOnce: boolean, gifted: boolean): HouseState {
  let state = paired(id);
  if (gifted) for (const deco of decos) state = play(state, 'a', { type: 'coupon.deposit', text: `instead of ${deco.id}` });
  const placeDeco = () => {
    for (const decoId of unplacedDeco(state)) {
      const spots = moveSpotsFor(piece(decoId), state, chapter);
      expect(spots.length, `Platz für ${decoId} in ${id}`).toBeGreaterThan(0);
      state = play(state, 'b', { type: 'piece.move', pieceId: decoId, spotId: spots[0]!.id });
    }
  };
  for (const turn of turnNumbers) {
    state = complete(state, turn - state.done.length);
    const open = state.buildTurns.find((t) => t.n === turn);
    expect(open?.offer.length, `Angebot im Bauzug ${turn} in ${id}`).toBeGreaterThan(0);
    const chosen = pick(open!.offer, turn);
    state = play(state, open!.chooser, { type: 'build.choose', turn, pieceId: chosen });
    const spots = placeSpotsFor(piece(chosen), state, chapter);
    expect(spots.length, `Platz für ${chosen} im Bauzug ${turn} in ${id}`).toBeGreaterThan(0);
    state = play(state, otherSlot(open!.chooser), { type: 'build.place', turn, spotId: place(spots, turn).id });
    if (decoAtOnce) placeDeco();
  }
  // Die Aufgaben nach dem letzten Bauzug (falls das Kapitel nicht genau damit endet) zählen noch.
  state = complete(state, chapter.taskOrder.length - state.done.length);
  placeDeco();
  return state;
}

describe('Kapitel 2 im ganzen Kapitel, in vielen Häusern', () => {
  it('die Voraussetzungen: jede dritte Aufgabe bringt einen Bauzug, es gibt 20 davon und Dekostücke an den Meilensteinen ohne festen Gutschein', () => {
    expect(every).toBe(3);
    expect(turnNumbers).toHaveLength(20);
    expect(turnNumbers.at(0)).toBe(3);
    expect(turnNumbers.at(-1)).toBe(chapter.taskOrder.length);
    const fixedAt = new Set(chapter.coupons.map((c) => c.milestone));
    expect(decos.map((d) => d.milestone!).sort((x, y) => x - y)).toEqual(chapter.milestones.filter((m) => !fixedAt.has(m)));
  });

  it.each(choosers)('%s: jeder der 20 Bauzüge bringt ein Stück, und jedes Dekostück findet seinen Platz – sofort oder erst am Schluss', (_, pick) => {
    for (let house = 0; house < 40; house++) {
      for (const decoAtOnce of [true, false]) {
        const place = placers[house % placers.length]!;
        const end = playChapter(`house-${house}`, pick, place, decoAtOnce, false);
        expect(end.buildTurns.map((t) => t.n)).toEqual(turnNumbers);
        expect(end.buildTurns.filter((t) => t.placedAt !== null)).toHaveLength(turnNumbers.length);
        expect(unplacedDeco(end)).toEqual([]);
        expect(end.milestones.flatMap((m) => (m.decoPiece ? [m.decoPiece] : [])).sort()).toEqual(decos.map((d) => d.id).sort());
        expect(end.placements).toHaveLength(turnNumbers.length + decos.length);
        expect(new Set(end.placements.map((p) => p.spotId)).size).toBe(end.placements.length);
      }
    }
  });

  it.each(choosers)('%s: auch mit geheimen Gutscheinen an allen freien Meilensteinen (keine Dekostücke) bringt jeder Bauzug ein Stück', (_, pick) => {
    for (let house = 0; house < 40; house++) {
      const end = playChapter(`house-${house}`, pick, placers[house % placers.length]!, true, true);
      expect(end.milestones.every((m) => m.decoPiece === null)).toBe(true);
      expect(end.buildTurns.filter((t) => t.placedAt !== null)).toHaveLength(turnNumbers.length);
      expect(end.placements).toHaveLength(turnNumbers.length);
    }
  });

  it('die Platzrechnung geht ohne Rest auf: 20 Bauzüge und 7 Dekostücke füllen alle Plätze des Busses', () => {
    const spots = chapter.rooms.flatMap((r) => r.spots);
    expect(spots).toHaveLength(turnNumbers.length + decos.length);
    const end = playChapter('house-full', (offer) => offer[0]!, placers[0]!, true, false);
    expect(end.placements).toHaveLength(spots.length);
  });
});

