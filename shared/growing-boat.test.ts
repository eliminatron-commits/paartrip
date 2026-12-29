// Ein Boot, das wächst (Kapitel 3): Ein Platz gilt erst ab der Aufgabe, mit der sein Rumpfteil dazukommt (`from`). Gespielt in
// vielen Häusern, nur mit den Regeln und den Zahlen aus dem Plan des Kapitels: 45 Aufgaben, jede dritte bringt einen Bauzug (15),
// fünf Dekostücke, 20 Plätze in zwölf Arten, von denen 7 von Anfang an da sind, 6 mit Aufgabe 11 und 7 mit Aufgabe 26 kommen.
// Es geht genau auf: Kein Bauzug darf entfallen, jedes Dekostück muss seinen Platz finden, und niemand stellt etwas auf einen
// Platz, den es noch nicht gibt.
import { describe, expect, it } from 'vitest';
import type { Action, ActionBody } from './actions.ts';
import type { RulesChapter, RulesContent } from './content-schema.ts';
import { type DoneTask, type HouseState, otherSlot, type Slot } from './model.ts';
import { applyAction, completeTask, createHouse, joinHouse, moveSpotsFor, placeSpotsFor, positionOf, type RuleContext, unplacedDeco } from './rules.ts';

const TASKS = 45;
/** Je Größe: ab welcher Aufgabe, und welche Platzarten dazukommen. */
const GROWTH: [from: number, kinds: string[]][] = [
  [1, ['bow', 'deck', 'bunk', 'wall', 'shelf', 'shelf', 'porthole']],
  [11, ['galley', 'dinette', 'lamp', 'wall', 'shelf', 'railing']],
  [26, ['bed', 'lamp', 'porthole', 'shelf', 'railing', 'deck', 'flag']],
];
const DECO: [milestone: number, kind: string][] = [[5, 'shelf'], [15, 'shelf'], [25, 'wall'], [35, 'railing'], [40, 'deck']];

const rooms: RulesChapter['rooms'] = GROWTH.map(([from, kinds]) => ({
  id: `part-${from}`,
  name: `Part ${from}`,
  ...(from > 1 ? { from } : {}),
  spots: kinds.map((kind, i) => ({ id: `part-${from}-${kind}-${i}`, kind, x: 0, y: 0, size: 1 })),
}));
const opens = new Map(rooms.flatMap((room) => room.spots.map((spot) => [spot.id, room.from ?? 1])));
const kinds = [...new Set(GROWTH.flatMap(([, list]) => list))];
const spotsOfKind = (kind: string) => GROWTH.flatMap(([, list]) => list).filter((k) => k === kind).length;
const chapter: RulesChapter = {
  number: 1,
  kind: 'trip',
  title: 'Boat',
  titleVi: 'Boat',
  rooms,
  taskOrder: Array.from({ length: TASKS }, (_, i) => `task-${i + 1}`),
  milestones: Array.from({ length: 9 }, (_, i) => 5 * (i + 1)),
  build: { offerSize: 3, firstChooser: 'a', every: 3 },
  tasks: [],
  story: [],
  // Von jeder Art ein Stück mehr, als es Plätze gibt; dazu die Dekostücke.
  pieces: [
    ...kinds.flatMap((kind) => Array.from({ length: spotsOfKind(kind) + 1 }, (_, i) => ({ id: `${kind}-${i + 1}`, name: kind, fits: [kind] }))),
    ...DECO.map(([milestone, kind]) => ({ id: `deco-${milestone}`, name: `Deco ${milestone}`, fits: [kind], milestone })),
  ],
  coupons: [10, 20, 30, 45].map((milestone) => ({ id: `fixed-${milestone}`, milestone, from: 'a' as const, to: 'b' as const, text: 'Tea' })),
} as unknown as RulesChapter;
const content: RulesContent = { chapters: [chapter] };
const ctx: RuleContext = { content, now: '2027-02-10T10:00:00.000Z' };
const piece = (id: string) => chapter.pieces.find((p) => p.id === id)!;
const decos = chapter.pieces.filter((p) => p.milestone !== undefined);
const TURNS = Array.from({ length: TASKS / 3 }, (_, i) => 3 * (i + 1));

let counter = 0;
const act = (body: ActionBody): Action => ({ ...body, id: `action-${String(++counter).padStart(6, '0')}`, at: ctx.now }) as Action;
function play(state: HouseState, slot: Slot, body: ActionBody): HouseState {
  const applied = applyAction(state, slot, act(body), ctx);
  if (applied.result.outcome !== 'applied') throw new Error(`Abgelehnt: ${JSON.stringify(body)}`);
  return applied.state;
}

/** Als stünde die nächste Aufgabe schon da: So spielt das Paar, wenn es am nächsten Tag weiterbaut. */
const nextDay = (state: HouseState): HouseState => {
  const taskId = chapter.taskOrder[state.done.length];
  return { ...state, task: taskId ? ({ taskId, availableOn: '2027-02-11', completedAt: null, progress: { type: 'puzzle', solvedBy: null } } as unknown as HouseState['task']) : null };
};
function complete(state: HouseState, count: number): HouseState {
  for (let i = 0; i < count; i++) {
    const done: DoneTask = { taskId: `task-${state.done.length + 1}`, completedAt: ctx.now, progress: { type: 'puzzle', solvedBy: 'a' } };
    state = completeTask({ ...state, task: null }, done, ctx).state;
  }
  return state;
}

type Pick = (offer: string[], turn: number) => string;
const choosers: [string, Pick][] = [
  ['wer wählt, nimmt das erste Angebot', (offer) => offer[0]!],
  ['wer wählt, nimmt reihum ein anderes', (offer, turn) => offer[turn % offer.length]!],
  ...decos.map((deco): [string, Pick] => [`wer wählt, macht es für ${deco.id} eng`, (offer) => offer.find((id) => piece(id).fits[0] === deco.fits[0]) ?? offer[0]!]),
];

interface Style {
  pick: Pick;
  /** Gebaut wird noch am Tag der Aufgabe oder erst am nächsten. */
  late: boolean;
  /** Alle Bauzüge erst, wenn so viele Aufgaben erledigt sind (0: jeder gleich). */
  hoard: number;
  decoAtOnce: boolean;
  gifted: boolean;
}

function playChapter(id: string, { pick, late, hoard, decoAtOnce, gifted }: Style): HouseState {
  let state = joinHouse(createHouse(id, 'Ada', ctx), 'Bao', ctx)!;
  if (gifted) for (const deco of decos) state = play(state, 'a', { type: 'coupon.deposit', text: `instead of ${deco.id}` });
  /** Jeder angebotene Platz ist schon da. */
  const open = (spots: { id: string }[]) => {
    for (const spot of spots) expect(opens.get(spot.id), `${spot.id} bei Aufgabe ${positionOf(state)}`).toBeLessThanOrEqual(positionOf(state));
    return spots;
  };
  const placeDeco = () => {
    for (const decoId of unplacedDeco(state)) {
      const spots = open(moveSpotsFor(piece(decoId), state, chapter));
      expect(spots.length, `Platz für ${decoId} in ${id}`).toBeGreaterThan(0);
      state = play(state, 'b', { type: 'piece.move', pieceId: decoId, spotId: spots.at(-1)!.id });
    }
  };
  for (const n of TURNS) {
    state = complete(state, n - state.done.length);
    if (n < hoard) continue;
    if (late) state = nextDay(state);
    for (let turn = state.buildTurns.find((t) => t.placedAt === null); turn; turn = state.buildTurns.find((t) => t.placedAt === null)) {
      expect(turn.offer.length, `Angebot im Bauzug ${turn.n} in ${id}`).toBeGreaterThan(0);
      const chosen = turn.chosen ?? pick(turn.offer, turn.n);
      state = play(state, turn.chooser, { type: 'build.choose', turn: turn.n, pieceId: chosen });
      const spots = open(placeSpotsFor(piece(chosen), state, chapter));
      expect(spots.length, `Platz für ${chosen} im Bauzug ${turn.n} in ${id}`).toBeGreaterThan(0);
      state = play(state, otherSlot(turn.chooser), { type: 'build.place', turn: turn.n, spotId: spots[turn.n % spots.length]!.id });
    }
    if (decoAtOnce) placeDeco();
  }
  state = complete(state, TASKS - state.done.length);
  placeDeco();
  return state;
}

describe('ein Boot, das wächst, in vielen Häusern', () => {
  it('die Zahlen aus dem Plan gehen genau auf: 15 Bauzüge und 5 Dekostücke für 20 Plätze', () => {
    expect(rooms.flatMap((room) => room.spots)).toHaveLength(TURNS.length + decos.length);
    expect(chapter.pieces.filter((p) => p.milestone === undefined)).toHaveLength(32);
  });

  it.each(choosers)('%s: jeder Bauzug bringt ein Stück, jedes Dekostück findet seinen Platz, am Ende bleibt keiner leer', (_, pick) => {
    for (let house = 0; house < 40; house++) {
      for (const [late, decoAtOnce] of [[false, true], [true, false]] as const) {
        const end = playChapter(`boat-${house}`, { pick, late, hoard: 0, decoAtOnce, gifted: false });
        expect(end.buildTurns.filter((t) => t.placedAt !== null)).toHaveLength(TURNS.length);
        expect(unplacedDeco(end)).toEqual([]);
        expect(new Set(end.placements.map((p) => p.spotId)).size).toBe(opens.size);
      }
    }
  });

  it.each(choosers)('%s: auch mit geheimen Gutscheinen statt der Dekostücke entfällt kein Bauzug', (_, pick) => {
    for (let house = 0; house < 40; house++) {
      const end = playChapter(`boat-${house}`, { pick, late: house % 2 === 0, hoard: 0, decoAtOnce: true, gifted: true });
      expect(end.buildTurns.filter((t) => t.placedAt !== null)).toHaveLength(TURNS.length);
      expect(end.placements).toHaveLength(TURNS.length);
    }
  });

  it('wer die Bauzüge lange liegen lässt, bekommt sie trotzdem alle', () => {
    for (let house = 0; house < 40; house++) {
      for (const hoard of [9, 24, 30, 45]) {
        const end = playChapter(`boat-${house}`, { pick: (offer, turn) => offer[turn % offer.length]!, late: false, hoard, decoAtOnce: false, gifted: false });
        expect(end.placements, `gebaut ab Aufgabe ${hoard}`).toHaveLength(opens.size);
      }
    }
  });
});

describe('ein Platz, den es noch nicht gibt', () => {
  const fresh = () => joinHouse(createHouse('boat-early', 'Ada', ctx), 'Bao', ctx)!;
  /** Kurz vor dem Wachsen: 10 Aufgaben erledigt, die elfte noch nicht erschienen. */
  const before = complete(fresh(), 10);
  const lateShelf = rooms[1]!.spots.find((spot) => spot.kind === 'shelf')!.id;

  it('leuchtet erst mit der Aufgabe, mit der das neue Rumpfteil dazukommt', () => {
    const deco = piece('deco-5');
    expect(positionOf(before)).toBe(10);
    expect(moveSpotsFor(deco, before, chapter).map((s) => s.id)).not.toContain(lateShelf);
    const after = nextDay(before);
    expect(positionOf(after)).toBe(11);
    expect(moveSpotsFor(deco, after, chapter).map((s) => s.id)).toContain(lateShelf);
  });

  it('der Server lehnt ihn ab, auch wenn ein Gerät ihn schickt', () => {
    const result = applyAction(before, 'a', act({ type: 'piece.move', pieceId: 'deco-5', spotId: lateShelf }), ctx).result;
    expect(result.outcome).toBe('rejected');
  });

  it('angeboten wird kein Stück, das nur dort stehen könnte', () => {
    for (let house = 0; house < 60; house++) {
      const state = complete(joinHouse(createHouse(`boat-offer-${house}`, 'Ada', ctx), 'Bao', ctx)!, 3);
      for (const id of state.buildTurns[0]!.offer) expect(GROWTH[0]![1]).toContain(piece(id).fits[0]);
    }
  });
});
