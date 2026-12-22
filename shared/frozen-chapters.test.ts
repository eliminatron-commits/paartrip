// Kapitel 1 und 2 bleiben genau, wie sie sind (feste Bedingung des Nutzers, 2026-12-22): Haus, Campingbus, Reisetagebuch,
// Fotos, Notizen und Gutscheine sind auch während und nach Kapitel 3 dieselben. Hier die Regeln; die Inhalte
// selbst bewacht scripts/frozen-content.test.ts, den Weg über den Worker worker/test/before-chapter3.test.ts und was auf dem
// iPhone zu sehen ist e2e/past-chapters.spec.ts.
//
// Der Stand in fixtures/house-before-chapter3.json ist ein ausgedachtes Paar, am 2026-12-22 mit den damaligen Regeln Tag für
// Tag gespielt: `running` am Tag von Aufgabe 58 der Reise (eine Antwort ist abgegeben, eine fehlt), `ended` nach der letzten
// Aufgabe. Er wird nie neu erzeugt – genau darin liegt sein Wert.
import { describe, expect, it } from 'vitest';
import generated from '../generated/content.json';
import withNext from '../generated-next/content-rules.json';
import { finishingSteps } from './autoplay.ts';
import type { Content, RulesContent } from './content-schema.ts';
import fixture from './fixtures/house-before-chapter3.json';
import type { HouseState, Slot } from './model.ts';
import { activeTurn, advance, applyAction, chapterComplete, chapterOf, moveSpotsFor, placeSpotsFor, type RuleContext, unplacedDeco } from './rules.ts';
import { visiblePhotoIds } from './share.ts';
import { type StoredHouseState, upgradeState } from './stored-state.ts';
import { nextDay } from './time.ts';
import { deriveView } from './view.ts';

const content = generated as unknown as Content;
/** Die echten Kapitel und dahinter die Testkapitel: So gibt es immer ein drittes. */
const rules = withNext as unknown as RulesContent;
const SLOTS: Slot[] = ['a', 'b'];
const stored = (which: 'running' | 'ended') => structuredClone(fixture[which].state) as unknown as StoredHouseState;
const viewOf = (state: HouseState, slot: Slot, now: string) => deriveView(state, slot, { content: rules, now, pairingCode: 'FIXTURE3' });

describe('ein Haus kurz vor Kapitel 3', () => {
  it('wird unverändert geladen', () => {
    for (const which of ['running', 'ended'] as const) expect(upgradeState(stored(which)), which).toEqual(fixture[which].state);
  });

  it('enthält alles, was erhalten bleiben muss: jede Antwortart, Notizen und Fotos von beiden, offene Entscheidungen, Gutscheine in jedem Stand', () => {
    const state = upgradeState(stored('running'));
    const kinds = new Set<string>();
    const shared = new Set<string>();
    let undecided = 0;
    for (const done of [...state.past.flatMap((p) => p.done), ...state.done]) {
      const { progress } = done;
      if (progress.type === 'knowme') {
        kinds.add(progress.submissions.a!.own.kind);
        if (progress.submissions.a!.own.kind === 'text' && progress.judged.length === 0) undecided++;
      } else if (progress.type === 'share') {
        for (const slot of SLOTS) if (progress.entries[slot]) shared.add(`${progress.entries[slot]!.photo ? 'photo' : 'note'}-${slot}`);
      }
    }
    expect(kinds).toEqual(new Set(['choice', 'text', 'who', 'scale', 'rank']));
    expect(shared).toEqual(new Set(['photo-a', 'photo-b', 'note-a', 'note-b']));
    expect(undecided).toBeGreaterThan(0);
    for (const chapter of [1, 2]) {
      const coupons = state.coupons.filter((c) => c.chapter === chapter);
      expect(new Set(coupons.map((c) => c.kind)), `Gutscheine aus Kapitel ${chapter}`).toEqual(new Set(['fixed', 'secret']));
      expect(new Set(coupons.map((c) => c.state)), `Gutscheine aus Kapitel ${chapter}`).toEqual(new Set(chapter === 1 ? ['unlocked', 'redeemed'] : ['veiled', 'unlocked', 'redeemed']));
    }
    expect(state.coupons.some((c) => c.chapter === 1 && c.state === 'unlocked' && c.redeemRequestedAt !== null), 'ein angefragter Gutschein').toBe(true);
  });

  it('spielt die Reise zu Ende und wechselt: Beide Kapitel stehen danach Wort für Wort in `past`, für beide Spieler', () => {
    let state = upgradeState(stored('running'));
    let day = fixture.running.now.slice(0, 10);
    let counter = 0;
    const act = (slot: Slot, action: object, ctx: RuleContext) => {
      const applied = applyAction(state, slot, { ...action, id: `frozen-${++counter}`, at: ctx.now } as Parameters<typeof applyAction>[2], ctx);
      expect(applied.result, JSON.stringify(action)).toMatchObject({ outcome: 'applied' });
      state = applied.state;
    };
    const before = structuredClone(state);
    const trip = chapterOf(state, rules);
    while (!chapterComplete(state, trip)) {
      const ctx: RuleContext = { content: rules, now: `${day}T19:00:00.000Z` };
      state = advance(state, ctx);
      const acted = SLOTS.filter((slot) => state.task!.progress.type === 'knowme' && state.task!.progress.submissions[slot]);
      for (const step of finishingSteps(state.task!.taskId, trip, acted)) act(step.slot, step.action, ctx);
      for (let turn = activeTurn(state); turn; turn = activeTurn(state)) {
        const pieceId = turn.offer[0]!;
        act(turn.chooser, { type: 'build.choose', turn: turn.n, pieceId }, ctx);
        act(turn.chooser === 'a' ? 'b' : 'a', { type: 'build.place', turn: turn.n, spotId: placeSpotsFor(trip.pieces.find((p) => p.id === pieceId)!, state, trip)[0]!.id }, ctx);
      }
      for (const pieceId of unplacedDeco(state)) act('a', { type: 'piece.move', pieceId, spotId: moveSpotsFor(trip.pieces.find((p) => p.id === pieceId)!, state, trip)[0]!.id }, ctx);
      for (const m of state.milestones) for (const slot of SLOTS) if (!m.seenBy.includes(slot)) act(slot, { type: 'milestone.seen', milestone: m.at }, ctx);
      day = nextDay(day);
    }
    const end = structuredClone(state);
    const now = `${day}T19:00:00.000Z`;
    state = advance(state, { content: rules, now });

    expect(state.chapter).toBe(3);
    expect(state.past.map((p) => p.number)).toEqual([1, 2]);
    // Kapitel 1 ist genau das aus dem Altstand, Kapitel 2 genau das, was am letzten Tag dastand.
    expect(state.past[0]).toEqual(before.past[0]);
    expect(state.past[1]).toEqual({ number: 2, startedAt: end.chapterStartedAt, endedAt: state.past[1]!.endedAt, done: end.done, buildTurns: end.buildTurns, placements: end.placements, milestones: end.milestones });
    expect(state.past[1]!.done.slice(0, before.done.length)).toEqual(before.done);
    for (const placement of before.placements) expect(state.past[1]!.placements).toContainEqual(placement);
    // Kein Gutschein verschwindet oder ändert sich; dazu kommen nur die des neuen Kapitels.
    expect(state.coupons.slice(0, end.coupons.length)).toEqual(end.coupons);
    expect(state.coupons.slice(end.coupons.length).every((c) => c.chapter === 3)).toBe(true);

    for (const slot of SLOTS) {
      const view = viewOf(state, slot, now);
      expect(view.past, slot).toEqual(state.past.map(({ buildTurns: _turns, ...rest }) => rest));
      // Jeder Text bleibt lesbar: feste aus den Inhalten, geheime aus dem Stand – alle aus Kapitel 1 und 2 sind ausgepackt.
      for (const coupon of view.coupons.filter((c) => c.chapter < 3)) {
        const own = state.coupons.find((c) => c.id === coupon.id)!;
        const text = own.kind === 'secret' ? own.text : content.chapters.flatMap((c) => c.coupons).find((c) => c.id === coupon.id)!.text;
        expect(coupon, `${slot}: ${coupon.id}`).toMatchObject({ text, state: own.state });
      }
      // Und jedes Foto der Reise lässt sich weiter abrufen.
      const photos = [...before.done, ...end.done].flatMap((d) => (d.progress.type === 'share' ? Object.values(d.progress.entries).flatMap((e) => (e?.photo ? [e.photo.id] : [])) : []));
      expect(photos.length).toBeGreaterThan(0);
      expect(visiblePhotoIds(view), slot).toEqual(new Set(photos));
    }
  });
});
