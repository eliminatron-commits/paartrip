// Das Haus des Paars, wie es vor Phase 7 gespeichert wurde, liegt als Zeile in D1 – unverändert in seiner alten Form,
// ohne upgradeState vor dem Schreiben – und spielt über die echte Schnittstelle mit den ausgelieferten Inhalten
// Kapitel 1 zu Ende und in die Reise hinein. Belegt wird, dass nichts verloren geht: Antworten und Herzen, Plätze,
// Meilensteine, feste und geheime Gutscheine samt Einlöse-Stand. Dieselbe Frage nur mit den Regeln (ohne Worker, ohne
// Datenbank) beantwortet der letzte Block in shared/chapters.test.ts; der Altstand selbst: shared/stored-state.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RulesContent } from '../../shared/content-schema.ts';
import type { CouponView, HouseState, HouseView, Slot } from '../../shared/model.ts';
import { otherSlot } from '../../shared/model.ts';
import { activeTurn, moveSpotsFor, placeSpotsFor, unplacedDeco } from '../../shared/rules.ts';
import { type StoredHouseState, upgradeState } from '../../shared/stored-state.ts';
import { nextDay } from '../../shared/time.ts';
import { deriveView } from '../../shared/view.ts';
import before from '../../shared/fixtures/house-before-phase7.json';
import viewBeforeA from '../../shared/fixtures/view-before-phase7-a.json';
import viewBeforeB from '../../shared/fixtures/view-before-phase7-b.json';
import { applied, finishChapter } from './chapter-play.ts';
import { action, noon, ORIGIN, type Pair, pair, PRODUCTION, playTask, sync } from './client.ts';
import { type LocalApi, startLocalApi } from './local-api.ts';

const content: RulesContent = PRODUCTION;
const one = content.chapters.find((c) => c.number === 1)!;
const trip = content.chapters.find((c) => c.number === 2)!;
const SLOTS: Slot[] = ['a', 'b'];
const oldViews = { a: viewBeforeA, b: viewBeforeB };
/** Die gespeicherte Zeile: das Paar hat sich zum Zeitpunkt des Altstands zuletzt abgeglichen. */
const SAVED_AT = before.now;
/** Tag nach dem Altstand: Dort liegt die offene Aufgabe schon, hier beginnt das Weiterspielen. */
const RESUME = nextDay(SAVED_AT.slice(0, 10));

const oldState = () => JSON.parse(JSON.stringify(before.state)) as StoredHouseState;
const pieceOfTrip = (id: string) => trip.pieces.find((piece) => piece.id === id)!;

let api: LocalApi;
let players: Pair;
let houseId: string;
/** Tag der letzten Aufgabe von Kapitel 1 und erster Tag der Reise; gesetzt vom ersten Test. */
let lastOfOne: string;
let firstTripDay: string;

async function storedRow(): Promise<Record<string, unknown>> {
  const row = await (await api.db()).prepare('SELECT state FROM houses WHERE id = ?').bind(houseId).first<{ state: string }>();
  return JSON.parse(row!.state) as Record<string, unknown>;
}

const viewAt = async (slot: Slot, now: string): Promise<HouseView> => (await sync(api, players[slot].token, [], now)).json.view;

beforeAll(async () => {
  api = await startLocalApi({ origin: ORIGIN });
  // Ein Haus mit zwei gekoppelten Geräten (Token nur als Hash in devices), dessen Stand dann durch den Altstand ersetzt
  // wird – genau so, wie die Zeile des echten Hauses in der Datenbank steht.
  players = await pair(api, undefined, SAVED_AT);
  houseId = players.a.view.houseId;
  const stored = { ...oldState(), id: houseId };
  await (await api.db()).prepare('UPDATE houses SET state = ? WHERE id = ?').bind(JSON.stringify(stored), houseId).run();
});
afterAll(async () => {
  await api.close();
});

describe('Haus von vor Phase 7 in D1', () => {
  it('Kapitel 1 wird zu Ende gespielt, am selben Tag gibt es keinen Wechsel, am Folgetag beginnt Kapitel 2; nichts geht verloren', async () => {
    // Ausgangslage: Die Zeile hat die alte Form (kein Kapitelstart, keine früheren Kapitel).
    const raw = await storedRow();
    expect(raw).not.toHaveProperty('past');
    expect(raw).not.toHaveProperty('chapterStartedAt');
    expect(raw.done).toHaveLength(before.state.done.length);

    // Der erste Abgleich antwortet wie die alte App-Version, nur um Kapitel der Gutscheine und leere Liste früherer Kapitel ergänzt.
    for (const slot of SLOTS) {
      const view = await viewAt(slot, SAVED_AT);
      const old = oldViews[slot];
      expect(view, `Sicht von ${slot}`).toEqual({ ...old, houseId, coupons: old.coupons.map((c) => ({ ...c, chapter: 1 })), past: [] });
    }

    // Offener Bauzug aus dem Altstand: Er lässt sich mit den heutigen Regeln wählen und setzen.
    const resume = noon(RESUME);
    let view = await viewAt('a', resume);
    const open = activeTurn(view)!;
    expect(open, 'der Altstand hat einen offenen Bauzug').toMatchObject({ chosen: null });
    expect(open.n).toBe(before.state.buildTurns.at(-1)!.n);
    const pieceId = open.offer[0]!;
    await applied(sync(api, players[open.chooser].token, [action({ type: 'build.choose', turn: open.n, pieceId })], resume), 'alter Bauzug wählen');
    view = await viewAt('a', resume);
    const spot = placeSpotsFor(one.pieces.find((p) => p.id === pieceId)!, view, one)[0]!;
    await applied(sync(api, players[otherSlot(open.chooser)].token, [action({ type: 'build.place', turn: open.n, spotId: spot.id })], resume), 'alten Bauzug setzen');

    // Kapitel 1 zu Ende: die offene Aufgabe, die übrigen Aufgaben, Bauzüge, Dekostücke und Szenen.
    lastOfOne = await finishChapter(api, content, players, RESUME);
    expect(lastOfOne > RESUME).toBe(true);

    // Am Tag der letzten Aufgabe bleibt es bei Kapitel 1; die nächste Aufgabe wird für morgen angekündigt.
    const sameDay = await viewAt('a', noon(lastOfOne));
    expect(sameDay.chapter).toBe(one.number);
    expect(sameDay.past).toEqual([]);
    expect(sameDay.done).toHaveLength(one.tasks.length);
    expect(sameDay.nextTaskOn).toBe(nextDay(lastOfOne));

    // Am Folgetag beginnt Kapitel 2 mit seiner ersten Aufgabe.
    firstTripDay = nextDay(lastOfOne);
    const states = await Promise.all(SLOTS.map((slot) => viewAt(slot, noon(firstTripDay))));
    for (const [i, view] of states.entries()) {
      const slot = SLOTS[i]!;
      expect(view.chapter, slot).toBe(trip.number);
      expect(view.task, slot).toMatchObject({ taskId: trip.taskOrder[0], availableOn: firstTripDay, completedAt: null });
      expect(view.done, slot).toEqual([]);
      expect(view.past.map((p) => p.number), slot).toEqual([one.number]);
    }

    // Nichts geht verloren: Kapitel 1 steht vollständig in past[0].
    for (const slot of SLOTS) {
      const [past] = states[SLOTS.indexOf(slot)]!.past;
      const mine = oldViews[slot];
      expect(past!.done.map((d) => d.taskId), slot).toEqual(one.taskOrder);
      // Die 23 alten Aufgaben mit Antworten und Herzen: so, wie die alte Sicht und deriveView sie für diesen Spieler zeigen.
      const reference = deriveView(upgradeState(oldState()), slot, { content, now: SAVED_AT, pairingCode: 'FIXTURE2' }).done;
      expect(past!.done.slice(0, mine.done.length), slot).toEqual(mine.done);
      expect(past!.done.slice(0, reference.length), slot).toEqual(reference);
      // Alle alten Plätze stehen noch an ihrem Platz, jeder Platz ist nur einmal belegt.
      for (const placement of mine.placements) expect(past!.placements, slot).toContainEqual(placement);
      expect(new Set(past!.placements.map((p) => p.spotId)).size).toBe(past!.placements.length);
      // Meilensteine: die alten unverändert bis auf die Szene, die inzwischen auch der andere gesehen hat.
      expect(past!.milestones.map((m) => m.at), slot).toEqual(one.milestones);
      for (const old of mine.milestones) {
        const now = past!.milestones.find((m) => m.at === old.at)!;
        expect(now, `Meilenstein ${old.at}`).toMatchObject({ reachedAt: old.reachedAt, decoPiece: old.decoPiece });
        expect(now.seenBy, `Szene ${old.at}`).toEqual(expect.arrayContaining(old.seenBy));
      }
      expect(past!.milestones.every((m) => m.seenBy.length === 2)).toBe(true);
    }
    // Jede Aufgabe hat ein Stück gebracht, jedes Dekostück steht dazu: Es fehlt kein Platz.
    const past = states[0]!.past[0]!;
    expect(past.placements).toHaveLength(one.tasks.length + past.milestones.filter((m) => m.decoPiece).length);

    // Gutscheine: alle alten bleiben, mit Kapitel 1, Text und Stand; was verhüllt war, ist nach dem Meilenstein offen.
    for (const slot of SLOTS) {
      const coupons = states[SLOTS.indexOf(slot)]!.coupons;
      for (const old of before.state.coupons) {
        const textOf = (old.kind === 'secret' ? (old as { text?: string }).text : one.coupons.find((c) => c.id === old.id)!.text) ?? null;
        const expected: CouponView = {
          kind: old.kind as CouponView['kind'],
          id: old.id,
          chapter: 1,
          from: old.from as Slot,
          to: old.to as Slot,
          milestone: old.milestone,
          state: old.state === 'veiled' ? 'unlocked' : (old.state as CouponView['state']),
          redeemRequestedAt: old.redeemRequestedAt,
          redeemedAt: old.redeemedAt,
          text: textOf,
        };
        expect(coupons.find((c) => c.id === old.id), `${slot}: ${old.id}`).toEqual(expected);
      }
      // Kapitel 2 bringt seine fünf festen Gutscheine verhüllt mit: für die Beschenkte ohne Text.
      for (const coupon of trip.coupons) {
        const view = coupons.find((c) => c.id === coupon.id)!;
        expect(view, `${slot}: ${coupon.id}`).toMatchObject({ kind: 'fixed', chapter: trip.number, from: coupon.from, to: coupon.to, state: 'veiled', text: slot === coupon.from ? coupon.text : null });
      }
      expect(coupons).toHaveLength(before.state.coupons.length + trip.coupons.length);
    }

    // Die gespeicherte Zeile hat jetzt die heutige Form, und Kapitel 1 liegt unverändert in past.
    const saved = (await storedRow()) as unknown as HouseState;
    expect(saved.chapter).toBe(trip.number);
    expect(saved.past).toHaveLength(1);
    expect(saved.past[0]!.done).toHaveLength(one.tasks.length);
    expect(saved.past[0]!.done.slice(0, before.state.done.length)).toEqual(before.state.done);
  }, 120_000);

  it('der erste Halt der Reise wird ganz gespielt; ein Gutschein aus Kapitel 1 lässt sich währenddessen einlösen und bestätigen', async () => {
    // Was der erste Halt umfasst, sagen die Inhalte: alle Aufgaben bis zum ersten Meilenstein.
    const every = trip.build.every ?? 1;
    const stopTasks = trip.milestones[0]!;
    const milestone = stopTasks;
    const fixedMilestones = new Set(trip.coupons.map((c) => c.milestone));
    const decoOf = trip.pieces.find((p) => p.milestone === milestone)?.id ?? null;
    expect(stopTasks).toBeGreaterThan(every);

    let day = firstTripDay;
    for (let index = 0; index < stopTasks; index++) {
      const n = index + 1;
      const now = noon(day);
      const open = await viewAt('a', now);
      expect(open.task, `Aufgabe ${n}`).toMatchObject({ taskId: trip.taskOrder[index], availableOn: day, completedAt: null });
      expect(open.done, `vor Aufgabe ${n}`).toHaveLength(index);
      await playTask(api, players, now, index % 2 === 0 ? 'a' : 'b', content);

      let view = await viewAt('a', now);
      expect(view.done, `nach Aufgabe ${n}`).toHaveLength(n);
      if (n % every === 0) {
        // Ein Bauzug nach jeder n-ten Aufgabe, mit der Nummer der Aufgabe; einer wählt, der andere setzt.
        const turn = activeTurn(view)!;
        expect(turn, `Bauzug nach Aufgabe ${n}`).toMatchObject({ n, chosen: null });
        expect(turn.offer.length).toBeGreaterThan(0);
        const pieceId = turn.offer[0]!;
        await applied(sync(api, players[turn.chooser].token, [action({ type: 'build.choose', turn: n, pieceId })], now), `wählen im Bauzug ${n}`);
        view = await viewAt('a', now);
        const spot = placeSpotsFor(pieceOfTrip(pieceId), view, trip)[0];
        expect(spot, `freier Platz im Bauzug ${n}`).toBeDefined();
        view = await applied(sync(api, players[otherSlot(turn.chooser)].token, [action({ type: 'build.place', turn: n, spotId: spot!.id })], now), `setzen im Bauzug ${n}`);
      } else {
        expect(activeTurn(view), `kein Bauzug nach Aufgabe ${n}`).toBeNull();
      }
      if (n === milestone) {
        // Das Geschenk am Meilenstein: ein Dekostück liegt bereit (und wird aufgestellt) oder ein fester Gutschein wird frei.
        const reached = view.milestones.find((m) => m.at === n)!;
        expect(reached.decoPiece, 'Geschenk am Meilenstein').toBe(fixedMilestones.has(n) ? null : decoOf);
        for (const decoId of unplacedDeco(view)) {
          const spot = moveSpotsFor(pieceOfTrip(decoId), view, trip)[0];
          expect(spot, `Platz für ${decoId}`).toBeDefined();
          view = await applied(sync(api, players.b.token, [action({ type: 'piece.move', pieceId: decoId, spotId: spot!.id })], now), `Dekostück ${decoId}`);
        }
        // Die Szene sehen beide.
        for (const slot of SLOTS) await applied(sync(api, players[slot].token, [action({ type: 'milestone.seen', milestone: n })], now), `Szene für ${slot}`);
      }
      day = nextDay(day);
    }

    // Stand nach dem ersten Halt.
    const end = await viewAt('b', noon(nextDay(day)));
    const turns = Array.from({ length: stopTasks }, (_, i) => i + 1).filter((n) => n % every === 0);
    expect(end.chapter).toBe(trip.number);
    expect(end.done.map((d) => d.taskId)).toEqual(trip.taskOrder.slice(0, stopTasks));
    expect(end.buildTurns.map((t) => t.n)).toEqual(turns);
    expect(end.buildTurns.filter((t) => t.placedAt === null)).toEqual([]);
    expect(end.milestones).toMatchObject([{ at: milestone, seenBy: expect.arrayContaining(SLOTS) }]);
    expect(end.placements).toHaveLength(turns.length + (decoOf && !fixedMilestones.has(milestone) ? 1 : 0));
    // Der Meilenstein hat entweder ein Dekostück oder einen festen Gutschein, der jetzt offen ist.
    for (const coupon of trip.coupons.filter((c) => c.milestone <= milestone)) {
      expect(end.coupons.find((c) => c.id === coupon.id), coupon.id).toMatchObject({ state: 'unlocked', text: coupon.text });
    }
    // Das Kapitel 1 steht daneben unverändert.
    expect(end.past).toHaveLength(1);
    expect(end.past[0]!.done).toHaveLength(one.tasks.length);

    // Gutscheine aus Kapitel 1 einlösen, mitten in der Reise.
    const now = noon(nextDay(day));
    const couponOf = async (slot: Slot, id: string) => (await viewAt(slot, now)).coupons.find((c) => c.id === id)!;
    const oldRequested = before.state.coupons.find((c) => c.state === 'unlocked' && c.redeemRequestedAt !== null)!;
    const oldFree = before.state.coupons.find((c) => c.kind === 'secret' && c.state === 'unlocked' && c.redeemRequestedAt === null)!;
    const unlockedLater = before.state.coupons.find((c) => c.state === 'veiled')!;
    expect(oldRequested.id && oldFree.id && unlockedLater.id).toBeTruthy();
    const giver = (id: string) => before.state.coupons.find((c) => c.id === id)!.from as Slot;
    const taker = (id: string) => before.state.coupons.find((c) => c.id === id)!.to as Slot;

    // Schon angefragt im Altstand: Nur die Schenkende bestätigt, die Beschenkte nicht.
    const own = await sync(api, players[taker(oldRequested.id)].token, [action({ type: 'coupon.confirmRedeem', couponId: oldRequested.id })], now);
    expect(own.json.results[0]).toMatchObject({ outcome: 'rejected' });
    await applied(sync(api, players[giver(oldRequested.id)].token, [action({ type: 'coupon.confirmRedeem', couponId: oldRequested.id })], now), 'angefragten Gutschein bestätigen');
    // Noch nicht angefragt (geheim, freigeschaltet): Die Beschenkte fragt an, die Schenkende bestätigt.
    for (const id of [oldFree.id, unlockedLater.id]) {
      await applied(sync(api, players[taker(id)].token, [action({ type: 'coupon.requestRedeem', couponId: id })], now), `Gutschein ${id} anfragen`);
      expect(await couponOf(giver(id), id), `angefragt: ${id}`).toMatchObject({ state: 'unlocked', redeemRequestedAt: now });
      await applied(sync(api, players[giver(id)].token, [action({ type: 'coupon.confirmRedeem', couponId: id })], now), `Gutschein ${id} bestätigen`);
    }
    for (const id of [oldRequested.id, oldFree.id, unlockedLater.id]) {
      for (const slot of SLOTS) expect(await couponOf(slot, id), `${slot}: ${id}`).toMatchObject({ state: 'redeemed', redeemedAt: now, chapter: 1 });
    }
    // Der Gutschein, der schon im Altstand eingelöst war, bleibt mit seinem alten Zeitpunkt.
    const alreadyRedeemed = before.state.coupons.find((c) => c.state === 'redeemed')!;
    expect(await couponOf('a', alreadyRedeemed.id)).toMatchObject({ state: 'redeemed', redeemedAt: alreadyRedeemed.redeemedAt });
    // Ein Gutschein aus Kapitel 2 (noch verhüllt) lässt sich nicht anfragen.
    const stillVeiled = trip.coupons.find((c) => c.milestone > milestone)!;
    const early = await sync(api, players[stillVeiled.to].token, [action({ type: 'coupon.requestRedeem', couponId: stillVeiled.id })], now);
    expect(early.json.results[0]).toMatchObject({ outcome: 'rejected' });
  }, 120_000);
});
