// Kapitelwechsel nach den Regeln: Kapitel 1 bis zum Ende spielen, dann mit und ohne Folgekapitel weiter.
// Das Folgekapitel ist das Testkapitel aus scripts/test-chapter.ts (generated-next/, nie veröffentlicht).
import { describe, expect, it } from 'vitest';
import production from '../generated/content-rules.json';
import withNext from '../generated-next/content-rules.json';
import type { Action, ActionBody } from './actions.ts';
import { finishingSteps } from './autoplay.ts';
import type { RulesContent } from './content-schema.ts';
import type { Coupon, HouseState, Slot } from './model.ts';
import {
  activeTurn,
  advance,
  applyAction,
  chapterAfter,
  chapterComplete,
  chapterOf,
  chapterOpensOn,
  createHouse,
  joinHouse,
  milestoneForDeposit,
  moveSpotsFor,
  placeSpotsFor,
  type RuleContext,
  unplacedDeco,
} from './rules.ts';
import { nextDay } from './time.ts';
import { deriveView } from './view.ts';
import before from './fixtures/house-before-phase7.json';
import { type StoredHouseState, upgradeState } from './stored-state.ts';

const ONLY_ONE = production as unknown as RulesContent;
const TWO = withNext as unknown as RulesContent;
const START = '2027-02-01';
/** Mittag in Berlin (Winterzeit). */
const noon = (day: string) => new Date(`${day}T12:00:00+01:00`).toISOString();
const at = (day: string, time: string) => new Date(`${day}T${time}:00+01:00`).toISOString();

let counter = 0;
function act(state: HouseState, slot: Slot, body: ActionBody, ctx: RuleContext) {
  counter += 1;
  return applyAction(state, slot, { ...body, id: `chapter-test-${counter}`, at: ctx.now } as Action, ctx);
}
function must(state: HouseState, slot: Slot, body: ActionBody, ctx: RuleContext): HouseState {
  const applied = act(state, slot, body, ctx);
  if (applied.result.outcome !== 'applied') throw new Error(`abgelehnt: ${JSON.stringify(body)} → ${JSON.stringify(applied.result)}`);
  return applied.state;
}

/** Wählt und stellt den offenen Bauzug, so wie zwei Spieler es täten. */
function build(state: HouseState, ctx: RuleContext): HouseState {
  const chapter = chapterOf(state, ctx.content);
  const turn = activeTurn(state);
  if (!turn) return state;
  const piece = chapter.pieces.find((p) => p.id === turn.offer[0])!;
  state = must(state, turn.chooser, { type: 'build.choose', turn: turn.n, pieceId: piece.id }, ctx);
  const spot = placeSpotsFor(piece, state, chapter)[0]!;
  return must(state, turn.chooser === 'a' ? 'b' : 'a', { type: 'build.place', turn: turn.n, spotId: spot.id }, ctx);
}

function placeDeco(state: HouseState, ctx: RuleContext): HouseState {
  const chapter = chapterOf(state, ctx.content);
  for (const id of unplacedDeco(state)) {
    const piece = chapter.pieces.find((p) => p.id === id)!;
    state = must(state, 'a', { type: 'piece.move', pieceId: id, spotId: moveSpotsFor(piece, state, chapter)[0]!.id }, ctx);
  }
  return state;
}

function seeScenes(state: HouseState, ctx: RuleContext): HouseState {
  for (const m of state.milestones) for (const slot of ['a', 'b'] as const) if (!m.seenBy.includes(slot)) state = must(state, slot, { type: 'milestone.seen', milestone: m.at }, ctx);
  return state;
}

interface Played {
  state: HouseState;
  /** Tag, an dem die letzte Aufgabe erledigt wurde. */
  lastDay: string;
}

/**
 * Spielt das laufende Kapitel bis zur letzten Aufgabe, eine pro Tag, mit allem, was dazugehört. `keep` lässt
 * nach der letzten Aufgabe etwas liegen: den Bauzug, das Dekostück oder die Szene für b.
 */
function playChapter(state: HouseState, content: RulesContent, day: string, keep: { turn?: boolean; scene?: boolean; tasks?: number } = {}): Played {
  const chapter = chapterOf(state, content);
  let lastDay = day;
  for (let i = state.done.length; i < (keep.tasks ?? chapter.tasks.length); i++) {
    const ctx: RuleContext = { content, now: noon(day) };
    state = advance(state, ctx);
    expect(state.chapter).toBe(chapter.number);
    for (const step of finishingSteps(state.task!.taskId, chapter)) state = must(state, step.slot, step.action, ctx);
    const last = i === chapter.tasks.length - 1;
    if (!(last && keep.turn)) state = build(state, ctx);
    state = placeDeco(state, ctx);
    if (last && keep.scene) {
      for (const m of state.milestones) if (!m.seenBy.includes('a')) state = must(state, 'a', { type: 'milestone.seen', milestone: m.at }, ctx);
    } else state = seeScenes(state, ctx);
    lastDay = day;
    day = nextDay(day);
  }
  return { state, lastDay };
}

function newHouse(content: RulesContent): HouseState {
  const ctx: RuleContext = { content, now: noon(START) };
  return joinHouse(createHouse('house-chapters', 'Ada', ctx), 'Bao', ctx)!;
}

describe('Testkapitel', () => {
  it('folgt auf Kapitel 1, mit eigenen ids und denselben Meilenstein-Nummern 5 und 10', () => {
    // Seit Phase 10 folgen auf das Test-Haus noch die Test-Reise (t3-) und ein winziges Haus danach (t4-).
    expect(TWO.chapters.map((c) => [c.number, c.kind])).toEqual([
      [1, 'house'],
      [2, 'house'],
      [3, 'trip'],
      [4, 'house'],
    ]);
    const [one, two, trip, epilogue] = TWO.chapters;
    expect(two!.milestones).toEqual([5, 10]);
    expect(two!.milestones.every((m) => one!.milestones.includes(m))).toBe(true);
    expect(two!.tasks.every((t) => t.id.startsWith('t2-'))).toBe(true);
    expect(trip!.tasks.every((t) => t.id.startsWith('t3-'))).toBe(true);
    expect(epilogue!.tasks.every((t) => t.id.startsWith('t4-'))).toBe(true);
    // Auch die Reise trifft Meilenstein 10 aus Kapitel 1 und 2 – ein fehlender Kapitelfilter fiele auf.
    expect(trip!.milestones).toContain(10);
    // Kapitel 1 ist in beiden Bündeln dasselbe.
    expect(one).toEqual(ONLY_ONE.chapters[0]);
  });
});

describe('Test-Reise (Kapitel 3)', () => {
  it('wird über alle Kapitel ganz gespielt; einen Bauzug bringt nur jede dritte Aufgabe, und am Ende geht es weiter', () => {
    let { state, lastDay } = playChapter(newHouse(TWO), TWO, START);
    ({ state, lastDay } = playChapter(advance(state, { content: TWO, now: noon(nextDay(lastDay)) }), TWO, nextDay(lastDay)));
    state = advance(state, { content: TWO, now: noon(nextDay(lastDay)) });
    expect(state.chapter).toBe(3);
    const trip = chapterOf(state, TWO);
    expect(trip.build.every).toBe(3);
    ({ state, lastDay } = playChapter(state, TWO, nextDay(lastDay)));
    expect(state.done).toHaveLength(trip.tasks.length);
    const expected = Array.from({ length: Math.floor(trip.tasks.length / 3) }, (_, i) => (i + 1) * 3);
    expect(state.buildTurns.map((t) => t.n)).toEqual(expected);
    expect(state.buildTurns.every((t) => t.placedAt !== null)).toBe(true);
    expect(chapterComplete(state, trip)).toBe(true);
    // Danach das winzige Haus: Damit lässt sich die abgeschlossene Reise ansehen.
    const after = advance(state, { content: TWO, now: noon(nextDay(lastDay)) });
    expect(after.chapter).toBe(4);
    expect(after.past.map((p) => p.number)).toEqual([1, 2, 3]);
  });
});

describe('Ende von Kapitel 1 ohne Folgekapitel (so ist es live)', () => {
  it('bleibt wie bisher: kein Wechsel, keine nächste Aufgabe, kein Hinterlegen – auch Wochen später', () => {
    const { state, lastDay } = playChapter(newHouse(ONLY_ONE), ONLY_ONE, START);
    expect(chapterComplete(state, chapterOf(state, ONLY_ONE))).toBe(true);
    expect(chapterAfter(state, ONLY_ONE)).toBeNull();
    expect(chapterOpensOn(state, ONLY_ONE)).toBeNull();
    for (const day of [nextDay(lastDay), nextDay(nextDay(lastDay)), '2027-12-24']) {
      const ctx: RuleContext = { content: ONLY_ONE, now: noon(day) };
      expect(advance(state, ctx)).toBe(state);
      const view = deriveView(state, 'a', { content: ONLY_ONE, now: ctx.now, pairingCode: 'X' });
      expect(view.nextTaskOn).toBeNull();
      expect(view.past).toEqual([]);
      expect(act(state, 'b', { type: 'coupon.deposit', text: 'Later' }, ctx).result).toMatchObject({ outcome: 'rejected' });
    }
  });
});

describe('Wechsel in das nächste Kapitel', () => {
  it('kommt erst am Tag nach der letzten erledigten Aufgabe, um Mitternacht in Berlin', () => {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START);
    const late = advance(state, { content: TWO, now: at(lastDay, '23:59') });
    expect(late).toBe(state);
    // Die Sicht nennt schon den Tag – so steht auf Today "A new task arrives tomorrow".
    expect(deriveView(state, 'b', { content: TWO, now: noon(lastDay), pairingCode: 'X' }).nextTaskOn).toBe(nextDay(lastDay));

    const now = at(nextDay(lastDay), '00:01');
    const next = advance(state, { content: TWO, now });
    expect(next.chapter).toBe(2);
    expect(next.chapterStartedAt).toBe(now);
    expect(next.task).toMatchObject({ taskId: TWO.chapters[1]!.tasks[0]!.id, availableOn: nextDay(lastDay), completedAt: null });
    expect(next.done).toEqual([]);
    expect(next.buildTurns).toEqual([]);
    expect(next.placements).toEqual([]);
    expect(next.milestones).toEqual([]);
    // Kapitel 1 steht unverändert in past.
    expect(next.past).toEqual([
      {
        number: 1,
        startedAt: state.chapterStartedAt,
        endedAt: now,
        done: state.done,
        buildTurns: state.buildTurns,
        placements: state.placements,
        milestones: state.milestones,
      },
    ]);
    // Ein zweites advance am selben Tag ändert nichts mehr.
    expect(advance(next, { content: TWO, now: at(nextDay(lastDay), '18:00') })).toBe(next);
  });

  it('nach einer Pause: Wer die letzte Aufgabe erst zwei Tage später erledigt, wechselt am Tag danach', () => {
    const chapter = TWO.chapters[0]!;
    let { state, lastDay } = playChapter(newHouse(TWO), TWO, START, { tasks: chapter.tasks.length - 1 });
    // Die letzte Aufgabe erscheint an D, erledigt wird sie an D + 2.
    const dayD = nextDay(lastDay);
    state = advance(state, { content: TWO, now: noon(dayD) });
    expect(state.task).toMatchObject({ taskId: chapter.tasks.at(-1)!.id, availableOn: dayD });
    const dayD2 = nextDay(nextDay(dayD));
    const ctx: RuleContext = { content: TWO, now: noon(dayD2) };
    for (const step of finishingSteps(state.task!.taskId, chapter)) state = must(state, step.slot, step.action, ctx);
    state = seeScenes(placeDeco(build(state, ctx), ctx), ctx);
    expect(chapterComplete(state, chapter)).toBe(true);
    expect(advance(state, { content: TWO, now: at(dayD2, '23:00') }).chapter).toBe(1);
    expect(advance(state, { content: TWO, now: noon(nextDay(dayD2)) }).chapter).toBe(2);
  });

  it('wartet auf den letzten Bauzug, und wer ihn an einem späteren Tag abschließt, öffnet das Kapitel im selben Zug', () => {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START, { turn: true });
    const tomorrow = nextDay(lastDay);
    const ctx: RuleContext = { content: TWO, now: noon(tomorrow) };
    expect(activeTurn(state)).not.toBeNull();
    expect(chapterOpensOn(state, TWO)).toBeNull();
    expect(advance(state, ctx).chapter).toBe(1);
    // Der Worker ruft advance nach den Aktionen eines Abgleichs (worker/src/app.ts, handleSync).
    const built = build(state, ctx);
    expect(built.chapter).toBe(1);
    expect(advance(built, ctx).chapter).toBe(2);
  });

  it('wartet, bis b die letzte Szene gesehen hat', () => {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START, { scene: true });
    const ctx: RuleContext = { content: TWO, now: noon(nextDay(lastDay)) };
    expect(advance(state, ctx).chapter).toBe(1);
    const seen = seeScenes(state, ctx);
    expect(advance(seen, ctx).chapter).toBe(2);
  });

  it('wartet auf ein Dekostück, das noch nicht steht', () => {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START);
    const ctx: RuleContext = { content: TWO, now: noon(nextDay(lastDay)) };
    const deco = state.milestones.find((m) => m.decoPiece !== null)!.decoPiece!;
    const without: HouseState = { ...state, placements: state.placements.filter((p) => p.pieceId !== deco) };
    expect(unplacedDeco(without)).toEqual([deco]);
    expect(advance(without, ctx).chapter).toBe(1);
    expect(advance(placeDeco(without, ctx), ctx).chapter).toBe(2);
  });

  it('was die Inhalte nicht mehr kennen, hält den Wechsel nie auf', () => {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START);
    const ctx: RuleContext = { content: TWO, now: noon(nextDay(lastDay)) };
    const stuck: HouseState = {
      ...state,
      buildTurns: [...state.buildTurns, { n: 99, chooser: 'a', offer: ['gone-piece'], chosen: 'gone-piece', placedAt: null }],
      milestones: [...state.milestones.slice(0, -1), { ...state.milestones.at(-1)!, decoPiece: 'gone-deco' }],
    };
    expect(activeTurn(stuck)?.n).toBe(99);
    expect(unplacedDeco(stuck)).toContain('gone-deco');
    expect(advance(stuck, ctx).chapter).toBe(2);
  });
});

describe('Im neuen Kapitel', () => {
  function inChapterTwo(): { state: HouseState; day: string } {
    const { state, lastDay } = playChapter(newHouse(TWO), TWO, START);
    const day = nextDay(lastDay);
    return { state: advance(state, { content: TWO, now: noon(day) }), day };
  }

  it('zählen Bauzüge und Meilensteine von vorn, mit Dekostück und festem Gutschein des neuen Kapitels', () => {
    let { state, day } = inChapterTwo();
    const two = TWO.chapters[1]!;
    for (let i = 0; i < 5; i++) {
      const ctx: RuleContext = { content: TWO, now: noon(day) };
      state = advance(state, ctx);
      for (const step of finishingSteps(state.task!.taskId, two)) state = must(state, step.slot, step.action, ctx);
      if (i === 0) expect(activeTurn(state)).toMatchObject({ n: 1, chooser: two.build.firstChooser });
      state = build(state, ctx);
      day = nextDay(day);
    }
    expect(state.done).toHaveLength(5);
    expect(state.milestones).toEqual([expect.objectContaining({ at: 5, decoPiece: two.pieces.find((p) => p.milestone === 5)!.id })]);
    expect(state.coupons.filter((c) => c.chapter === 2)).toEqual([expect.objectContaining({ id: 't2-fixed-10', state: 'veiled', from: 'b', to: 'a' })]);
  });

  it('Gutscheine aus Kapitel 1 belegen keine Meilensteine von Kapitel 2 und werden dort nicht noch einmal geöffnet', () => {
    const { state, day } = inChapterTwo();
    const ctx: RuleContext = { content: TWO, now: noon(day) };
    // Ein (künstlich) noch verhüllter geheimer Gutschein aus Kapitel 1 an Meilenstein 5.
    const leftover: Coupon = { kind: 'secret', id: 'old-secret', chapter: 1, from: 'a', to: 'b', milestone: 5, state: 'veiled', redeemRequestedAt: null, redeemedAt: null, text: 'Old' };
    // Nur dieser Gutschein, sonst keiner: Ohne Kapitelfilter wäre 5 belegt und 10 frei.
    const alone: HouseState = { ...state, coupons: [leftover] };
    expect(milestoneForDeposit(alone, chapterOf(alone, TWO))).toBe(5);
    expect(must(alone, 'b', { type: 'coupon.deposit', text: 'Only one so far' }, ctx).coupons.at(-1)).toMatchObject({ chapter: 2, milestone: 5 });
    let s: HouseState = { ...state, coupons: [...state.coupons, leftover] };
    expect(milestoneForDeposit(s, chapterOf(s, TWO))).toBe(5);
    s = must(s, 'b', { type: 'coupon.deposit', text: 'For milestone five of the new chapter' }, ctx);
    expect(s.coupons.at(-1)).toMatchObject({ chapter: 2, milestone: 5, state: 'veiled' });
    let d = day;
    for (let i = 0; i < 5; i++) {
      const c: RuleContext = { content: TWO, now: noon(d) };
      s = advance(s, c);
      for (const step of finishingSteps(s.task!.taskId, chapterOf(s, TWO))) s = must(s, step.slot, step.action, c);
      s = build(s, c);
      d = nextDay(d);
    }
    expect(s.coupons.find((c) => c.id === 'old-secret')?.state).toBe('veiled');
    expect(s.coupons.find((c) => c.chapter === 2 && c.kind === 'secret')?.state).toBe('unlocked');
    // Wo ein geheimer Gutschein liegt, kommt kein Dekostück.
    expect(s.milestones[0]).toMatchObject({ at: 5, decoPiece: null });
  });

  it('Gutscheine aus Kapitel 1 bleiben einlösbar und behalten ihren Text', () => {
    const { state, day } = inChapterTwo();
    const ctx: RuleContext = { content: TWO, now: noon(day) };
    const fixed30 = state.coupons.find((c) => c.id === 'fixed-30')!;
    expect(fixed30).toMatchObject({ chapter: 1, state: 'unlocked' });
    let s = must(state, fixed30.to, { type: 'coupon.requestRedeem', couponId: 'fixed-30' }, ctx);
    s = must(s, fixed30.from, { type: 'coupon.confirmRedeem', couponId: 'fixed-30' }, ctx);
    expect(s.coupons.find((c) => c.id === 'fixed-30')?.state).toBe('redeemed');
    const view = deriveView(s, fixed30.to, { content: TWO, now: ctx.now, pairingCode: 'X' });
    expect(view.coupons.find((c) => c.id === 'fixed-30')?.text).toBe(TWO.chapters[0]!.coupons.find((c) => c.id === 'fixed-30')!.text);
  });

  it('veraltete Aktionen aus Kapitel 1 werden abgelehnt, die Entscheidung über eine frei getippte Antwort wirkt weiter', () => {
    const { state, day } = inChapterTwo();
    const ctx: RuleContext = { content: TWO, now: noon(day) };
    const old = state.past[0]!;
    const oldPlacement = old.placements[0]!;
    for (const body of [
      { type: 'build.place', turn: old.buildTurns.length, spotId: oldPlacement.spotId },
      { type: 'build.choose', turn: 1, pieceId: oldPlacement.pieceId },
      { type: 'piece.move', pieceId: oldPlacement.pieceId, spotId: oldPlacement.spotId },
      { type: 'milestone.seen', milestone: 30 },
      { type: 'reallife.confirm', taskId: old.done.at(-1)!.taskId },
    ] as ActionBody[]) {
      expect(act(state, 'a', body, ctx).result, body.type).toMatchObject({ outcome: 'rejected' });
    }

    const text = TWO.chapters[0]!.tasks.find((t) => t.type === 'knowme' && t.answer.kind === 'text')!;
    const judged = act(state, 'a', { type: 'knowme.judge', taskId: text.id, counts: true }, ctx);
    expect(judged.result.outcome).toBe('applied');
    const progress = judged.state.past[0]!.done.find((d) => d.taskId === text.id)!.progress;
    expect(progress).toMatchObject({ judged: ['a'], hearts: expect.arrayContaining(['b']) });
    // Einmal reicht.
    expect(act(judged.state, 'a', { type: 'knowme.judge', taskId: text.id, counts: false }, ctx).result).toMatchObject({ outcome: 'rejected' });
  });
});

describe('Das Haus des echten Paars (Altstand von vor Phase 7)', () => {
  it('spielt Kapitel 1 zu Ende und wechselt – alle Erinnerungen, Stücke und Gutscheine bleiben erhalten', () => {
    const upgraded = upgradeState(JSON.parse(JSON.stringify(before.state)) as StoredHouseState);
    let { state, lastDay } = playChapter(upgraded, TWO, '2026-12-08');
    const ctx: RuleContext = { content: TWO, now: noon(lastDay) };
    while (activeTurn(state)) state = build(state, ctx);
    state = seeScenes(placeDeco(state, ctx), ctx);
    const next = advance(state, { content: TWO, now: noon(nextDay(lastDay)) });

    expect(next.chapter).toBe(2);
    const [one] = next.past;
    expect(one!.done.slice(0, 23)).toEqual(upgraded.done);
    expect(one!.done).toHaveLength(30);
    for (const placement of upgraded.placements) expect(one!.placements).toContainEqual(placement);
    expect(one!.milestones.map((m) => m.at)).toEqual([5, 10, 15, 20, 25, 30]);
    for (const coupon of upgraded.coupons) expect(next.coupons).toContainEqual(expect.objectContaining({ id: coupon.id, chapter: 1, ...(coupon.kind === 'secret' ? { text: coupon.text } : {}) }));
    expect(next.coupons.find((c) => c.id === 'fixed-20')?.state).toBe('redeemed');
    expect(next.coupons.find((c) => c.id === 'fixed-10')).toMatchObject({ state: 'unlocked', redeemRequestedAt: expect.any(String) });
  });
});

