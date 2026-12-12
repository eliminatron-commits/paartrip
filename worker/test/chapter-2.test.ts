// Der ganze Weg durch Kapitel 2 (die Reise) mit den echten, ausgelieferten Inhalten über die echte Schnittstelle:
// Zwei Spieler spielen Kapitel 1 zu Ende, am Tag danach beginnt Kapitel 2, und jede seiner 60 Aufgaben erscheint an
// ihrem Tag (gestellte Uhr). Bauzüge, Dekostücke, Szenen und feste Gutscheine gehen über die echten Aktionen.
// Kapitel 1 allein spielt worker/test/chapter.test.ts; der Kapitelwechsel mit Testkapitel steht in chapters.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RulesContent } from '../../shared/content-schema.ts';
import { otherSlot, type Slot } from '../../shared/model.ts';
import { activeTurn, moveSpotsFor, placeSpotsFor, unplacedDeco } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { applied, finishChapter } from './chapter-play.ts';
import { action, noon, ORIGIN, pair, PRODUCTION, playTask, sync } from './client.ts';
import { type LocalApi, startLocalApi } from './local-api.ts';

const content: RulesContent = PRODUCTION;
const one = content.chapters.find((c) => c.number === 1)!;
const trip = content.chapters.find((c) => c.number === 2)!;
const pieceOf = (id: string) => trip.pieces.find((piece) => piece.id === id)!;
/** Erster Spieltag der gestellten Uhr. */
const START = '2027-01-11';

let api: LocalApi;

beforeAll(async () => {
  api = await startLocalApi({ origin: ORIGIN });
});
afterAll(async () => {
  await api.close();
});

describe('Durchlauf von Kapitel 2 mit den echten Inhalten', () => {
  it('Kapitel 1 zu Ende, am Folgetag beginnt Kapitel 2, jede der 60 Aufgaben erscheint an ihrem Tag, jeder Bauzug und jedes Dekostück kommt in den Bus', async () => {
    // Das Kapitel hat genau das, was die Inhalte sagen – nicht ein Wert ist hier vorgegeben.
    const every = trip.build.every ?? 1;
    const turns = trip.taskOrder.filter((_, i) => (i + 1) % every === 0).length;
    const fixedMilestones = new Set(trip.coupons.map((c) => c.milestone));
    const decoOf = (milestone: number) => trip.pieces.find((p) => p.milestone === milestone)?.id ?? null;

    const players = await pair(api, undefined, noon(START));
    const lastOfOne = await finishChapter(api, content, players, START);

    // Am Tag der letzten Aufgabe bleibt es in Kapitel 1, die nächste Aufgabe gibt es erst morgen.
    const sameDay = (await sync(api, players.a.token, [], noon(lastOfOne))).json.view;
    expect(sameDay.chapter).toBe(one.number);
    expect(sameDay.nextTaskOn).toBe(nextDay(lastOfOne));

    let day = nextDay(lastOfOne);
    let lastDay = day;
    const first = (await sync(api, players.b.token, [], noon(day))).json.view;
    expect(first.chapter).toBe(trip.number);
    expect(first.past.map((p) => p.number)).toEqual([one.number]);
    expect(first.done).toEqual([]);

    for (const [index, taskId] of trip.taskOrder.entries()) {
      const n = index + 1;
      const now = noon(day);
      const open = (await sync(api, players.a.token, [], now)).json.view;
      expect(open.task, `Aufgabe ${n}`).toMatchObject({ taskId, availableOn: day, completedAt: null });
      expect(open.done, `vor Aufgabe ${n}`).toHaveLength(index);
      // Mal tut der eine den letzten Schritt, mal der andere.
      await playTask(api, players, now, index % 2 === 0 ? 'a' : 'b', content);

      // Am selben Tag erscheint die nächste Aufgabe nicht: Sie kommt am Tag danach.
      let view = (await sync(api, players.a.token, [], now)).json.view;
      expect(view.task, `Aufgabe ${n} bleibt stehen`).toMatchObject({ taskId, completedAt: expect.any(String) });
      expect(view.nextTaskOn, `nach Aufgabe ${n}`).toBe(n < trip.taskOrder.length ? nextDay(day) : null);
      expect(view.done, `nach Aufgabe ${n}`).toHaveLength(n);

      if (n % every === 0) {
        // Ein Bauzug: Er trägt die Nummer der Aufgabe, die Rollen wechseln je Zug, einer wählt und der andere platziert.
        const turn = activeTurn(view)!;
        expect(turn, `Bauzug nach Aufgabe ${n}`).toMatchObject({ n, chosen: null });
        const k = n / every - 1;
        expect(turn.chooser, `Wähler im Bauzug ${n}`).toBe(k % 2 === 0 ? trip.build.firstChooser : otherSlot(trip.build.firstChooser));
        // Gegen Ende darf das Angebot kleiner werden (es zählt, was noch in den Bus passt) – leer ist es nie.
        expect(turn.offer.length, `Angebot im Bauzug ${n}`).toBeGreaterThan(0);
        const pieceId = turn.offer[k % turn.offer.length]!;
        await applied(sync(api, players[turn.chooser].token, [action({ type: 'build.choose', turn: n, pieceId })], now), `wählen im Bauzug ${n}`);
        view = (await sync(api, players.a.token, [], now)).json.view;
        const spot = placeSpotsFor(pieceOf(pieceId), view, trip)[0];
        expect(spot, `freier Platz im Bauzug ${n}`).toBeDefined();
        view = await applied(sync(api, players[otherSlot(turn.chooser)].token, [action({ type: 'build.place', turn: n, spotId: spot!.id })], now), `platzieren im Bauzug ${n}`);
      } else {
        expect(activeTurn(view), `kein Bauzug nach Aufgabe ${n}`).toBeNull();
      }

      // Am Meilenstein: ein Dekostück liegt bereit (einer stellt es auf) oder ein fester Gutschein wird frei.
      if (trip.milestones.includes(n)) {
        const reached = view.milestones.find((m) => m.at === n)!;
        expect(reached.decoPiece, `Geschenk am Meilenstein ${n}`).toBe(fixedMilestones.has(n) ? null : decoOf(n));
        for (const decoId of unplacedDeco(view)) {
          const spot = moveSpotsFor(pieceOf(decoId), view, trip)[0];
          expect(spot, `freier Platz für das Dekostück ${decoId}`).toBeDefined();
          const slot: Slot = index % 2 === 0 ? 'b' : 'a';
          view = await applied(sync(api, players[slot].token, [action({ type: 'piece.move', pieceId: decoId, spotId: spot!.id })], now), `Dekostück ${decoId} aufstellen`);
        }
      }
      expect(unplacedDeco(view), `nach Aufgabe ${n} liegt nichts mehr bereit`).toEqual([]);
      lastDay = day;
      day = nextDay(day);
    }

    // Ende: alle Aufgaben, Bauzüge und Dekostücke sind erledigt, die Szenen noch nicht alle gesehen.
    const end = (await sync(api, players.b.token, [], noon(lastDay))).json.view;
    expect(end.chapter).toBe(trip.number);
    expect(end.done.map((d) => d.taskId)).toEqual(trip.taskOrder);
    expect(end.milestones.map((m) => m.at)).toEqual(trip.milestones);
    expect(end.buildTurns.map((t) => t.n)).toEqual(trip.taskOrder.map((_, i) => i + 1).filter((n) => n % every === 0));
    expect(end.buildTurns).toHaveLength(turns);
    expect(end.buildTurns.filter((t) => t.placedAt === null)).toEqual([]);
    // Dekostücke dort, wo kein fester Gutschein liegt; jeder Platz nur einmal belegt.
    const decos = end.milestones.flatMap((m) => (m.decoPiece ? [m.decoPiece] : []));
    expect(decos).toEqual(trip.milestones.filter((m) => !fixedMilestones.has(m)).map((m) => decoOf(m)!));
    expect(end.placements).toHaveLength(turns + decos.length);
    expect(new Set(end.placements.map((p) => p.spotId)).size).toBe(end.placements.length);
    // Die festen Gutscheine dieses Kapitels sind freigeschaltet und für die Beschenkte lesbar.
    expect(end.coupons.filter((c) => c.chapter === trip.number && c.kind === 'fixed')).toMatchObject(trip.coupons.map((c) => ({ id: c.id, state: 'unlocked', text: c.text })));
    // Es gibt kein weiteres Kapitel: Die letzte Aufgabe bleibt erledigt stehen, nichts kommt nach.
    expect(end.task).toMatchObject({ taskId: trip.taskOrder.at(-1), completedAt: expect.any(String) });
    expect(end.nextTaskOn).toBeNull();

    // Beide sehen jede Szene; auch dann, und auch an späteren Tagen, kommt weder eine Aufgabe noch ein Kapitel.
    for (const m of end.milestones) {
      for (const slot of ['a', 'b'] as Slot[]) {
        if (m.seenBy.includes(slot)) continue;
        await applied(sync(api, players[slot].token, [action({ type: 'milestone.seen', milestone: m.at })], noon(lastDay)), `Szene ${m.at} für ${slot}`);
      }
    }
    for (let later = lastDay, i = 0; i < 3; i++, later = nextDay(later)) {
      const after = (await sync(api, players.a.token, [], noon(later))).json.view;
      expect(after.chapter, `${later}`).toBe(trip.number);
      expect(after.task, `${later}`).toMatchObject({ taskId: trip.taskOrder.at(-1), completedAt: expect.any(String) });
      expect(after.done, `${later}`).toHaveLength(trip.taskOrder.length);
      expect(after.milestones.every((m) => m.seenBy.length === 2)).toBe(true);
      expect(after.nextTaskOn, `${later}`).toBeNull();
    }
    // Zwei Kapitel mit jeweils 30 und 60 Aufgaben über HTTP: im vollen Lauf (jede Testdatei startet ihren eigenen
    // workerd) braucht das deutlich mehr als die üblichen 5 s.
  }, 240_000);
});
