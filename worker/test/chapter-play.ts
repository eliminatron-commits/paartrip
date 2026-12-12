// Handgriffe der Worker-Tests mit Testkapitel: ein ganzes Kapitel über die Schnittstelle durchspielen.
// Gemeinsam genutzt von chapters.test.ts (Kapitelwechsel) und share.test.ts (Notizen und Fotos).
import { expect } from 'vitest';
import type { SyncResponse } from '../../shared/api.ts';
import { TEST_PREFIX } from '../../scripts/test-chapter.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import { type HouseView, otherSlot, type Slot } from '../../shared/model.ts';
import { activeTurn, moveSpotsFor, placeSpotsFor, unplacedDeco } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { action, noon, type Pair, playTask, type Reply, sync } from './client.ts';
import type { LocalApi } from './local-api.ts';

/** Wie viele echte Kapitel es gibt: Die Testkapitel folgen darauf, ihre Nummer hängt davon ab. */
export function realChapterCount(content: RulesContent): number {
  return content.chapters.findIndex((c) => c.taskOrder.every((id) => id.startsWith(TEST_PREFIX)));
}

export async function applied(reply: Promise<Reply<SyncResponse>>, what: string): Promise<HouseView> {
  const { json, text } = await reply;
  expect(json.results, `${what}: ${text.slice(0, 300)}`).toMatchObject([{ outcome: 'applied' }]);
  return json.view;
}

/**
 * Spielt das laufende Kapitel über die Schnittstelle zu Ende: jede Aufgabe (eine pro Tag), jeder Bauzug, jedes
 * Dekostück, jede Szene. `keepScene` lässt die letzte Szene für b ungesehen. Liefert den Tag der letzten Aufgabe.
 */
export async function finishChapter(api: LocalApi, content: RulesContent, players: Pair, day: string, keepScene = false): Promise<string> {
  let view = (await sync(api, players.a.token, [], noon(day))).json.view;
  const chapter = content.chapters.find((c) => c.number === view.chapter)!;
  let last = day;
  while (view.done.length < chapter.tasks.length) {
    const now = noon(day);
    await playTask(api, players, now, 'b', content);
    view = (await sync(api, players.a.token, [], now)).json.view;
    const turn = activeTurn(view);
    if (turn) {
      const pieceId = turn.offer[0]!;
      await applied(sync(api, players[turn.chooser].token, [action({ type: 'build.choose', turn: turn.n, pieceId })], now), `wählen ${turn.n}`);
      view = (await sync(api, players.a.token, [], now)).json.view;
      const spot = placeSpotsFor(chapter.pieces.find((p) => p.id === pieceId)!, view, chapter)[0]!;
      view = await applied(sync(api, players[otherSlot(turn.chooser)].token, [action({ type: 'build.place', turn: turn.n, spotId: spot.id })], now), `platzieren ${turn.n}`);
    }
    for (const deco of unplacedDeco(view)) {
      const spot = moveSpotsFor(chapter.pieces.find((p) => p.id === deco)!, view, chapter)[0]!;
      view = await applied(sync(api, players.a.token, [action({ type: 'piece.move', pieceId: deco, spotId: spot.id })], now), `Dekostück ${deco}`);
    }
    const finalTask = view.done.length === chapter.tasks.length;
    for (const m of view.milestones) {
      for (const slot of ['a', 'b'] as Slot[]) {
        if (m.seenBy.includes(slot) || (finalTask && keepScene && slot === 'b')) continue;
        view = await applied(sync(api, players[slot].token, [action({ type: 'milestone.seen', milestone: m.at })], now), `Szene ${m.at} für ${slot}`);
      }
    }
    last = day;
    day = nextDay(day);
  }
  return last;
}

/**
 * Spielt die ersten `count` Kapitel nacheinander zu Ende (der Wechsel geschieht beim Abgleich am Tag danach) und liefert
 * den Tag der letzten Aufgabe. `keepScene` gilt für das letzte dieser Kapitel.
 */
export async function finishChapters(api: LocalApi, content: RulesContent, players: Pair, day: string, count: number, keepScene = false): Promise<string> {
  let last = day;
  for (let n = 1; n <= count; n++) {
    last = await finishChapter(api, content, players, n === 1 ? day : nextDay(last), keepScene && n === count);
  }
  return last;
}
