// Kapitelwechsel über die echte Schnittstelle: der Worker mit Testkapitel (worker/test/next/, nie veröffentlicht).
// Zwei Spieler spielen Kapitel 1 zu Ende, am Tag danach beginnt Kapitel 2 – beim Abgleich oder im Morgen-Lauf.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import withNext from '../../generated-next/content-rules.json';
import type { PushPayload, SyncResponse } from '../../shared/api.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import { type HouseState, type HouseView, type KnowMeAnswer, otherSlot, type Slot } from '../../shared/model.ts';
import { FORMAT_QUESTIONS } from '../../scripts/test-chapter.ts';
import { finishingSteps } from '../../shared/autoplay.ts';
import { activeTurn, advance, hasActed, moveSpotsFor, placeSpotsFor, unplacedDeco } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { action, call, noon, ORIGIN, type Pair, pair, playTask, type Reply, sync } from './client.ts';
import { type LocalApi, NEXT_CONFIG, startLocalApi } from './local-api.ts';
import { decryptPush, type FakePushService, newDeviceKeys, startFakePushService } from './receive.ts';

const TWO = withNext as unknown as RulesContent;
const [ONE_CH, TWO_CH] = TWO.chapters as [RulesContent['chapters'][number], RulesContent['chapters'][number]];
/** Winter: Kapitel 1 und der Wechsel liegen ganz vor der Zeitumstellung (berlin() rechnet mit +01:00). */
const START = '2027-01-04';
const berlin = (day: string, time: string) => new Date(`${day}T${time}+01:00`).toISOString();

/**
 * Die Speicherschicht des Workers direkt (wie in relink.test.ts): Ihre Typen gelten nur unter worker/tsconfig.json,
 * deshalb ohne statischen Import, mit dem nötigen Ausschnitt.
 */
interface HouseStore {
  loadHouse(db: unknown, id: string): Promise<{ id: string; code: string; rev: string; state: HouseState } | null>;
  saveHouse(db: unknown, house: { id: string; code: string; rev: string; state: HouseState }, next: HouseState, slot: Slot, seen: unknown[], now: string): Promise<boolean>;
}
const STORE_MODULE = '../src/store.ts';
const { loadHouse, saveHouse } = (await import(STORE_MODULE)) as HouseStore;

let api: LocalApi;
let service: FakePushService;

beforeAll(async () => {
  [api, service] = await Promise.all([startLocalApi({ origin: ORIGIN, config: NEXT_CONFIG }), startFakePushService()]);
});
afterAll(async () => {
  await Promise.all([api.close(), service.close()]);
});

async function applied(reply: Promise<Reply<SyncResponse>>, what: string): Promise<HouseView> {
  const { json, text } = await reply;
  expect(json.results, `${what}: ${text.slice(0, 300)}`).toMatchObject([{ outcome: 'applied' }]);
  return json.view;
}

/**
 * Spielt das laufende Kapitel über die Schnittstelle zu Ende: jede Aufgabe (eine pro Tag), jeder Bauzug, jedes
 * Dekostück, jede Szene. `keepScene` lässt die letzte Szene für b ungesehen. Liefert den Tag der letzten Aufgabe.
 */
async function finishChapter(players: Pair, day: string, keepScene = false): Promise<string> {
  let view = (await sync(api, players.a.token, [], noon(day))).json.view;
  const chapter = TWO.chapters.find((c) => c.number === view.chapter)!;
  let last = day;
  while (view.done.length < chapter.tasks.length) {
    const now = noon(day);
    await playTask(api, players, now, 'b', TWO);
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

describe('Kapitelwechsel über die Schnittstelle', () => {
  it('am Tag nach der letzten Aufgabe beginnt Kapitel 2; Kapitel 1 steht vollständig in past, die Antwort bleibt klein', async () => {
    const players = await pair(api, undefined, noon(START));
    const last = await finishChapter(players, START);

    const sameDay = (await sync(api, players.a.token, [], berlin(last, '23:59:00'))).json.view;
    expect(sameDay.chapter).toBe(1);
    expect(sameDay.nextTaskOn).toBe(nextDay(last));

    const reply = await sync(api, players.b.token, [], berlin(nextDay(last), '00:05:00'));
    const view = reply.json.view;
    expect(view.chapter).toBe(2);
    expect(view.task).toMatchObject({ taskId: TWO_CH.tasks[0]!.id, availableOn: nextDay(last), completedAt: null });
    expect(view.done).toEqual([]);
    expect(view.past).toHaveLength(1);
    expect(view.past[0]!.done.map((d) => d.taskId)).toEqual(ONE_CH.taskOrder);
    expect(view.past[0]!.milestones.map((m) => m.at)).toEqual(ONE_CH.milestones);
    expect(view.past[0]).not.toHaveProperty('buildTurns');
    // Feste Gutscheine aus Kapitel 1 behalten ihren Text, der von Kapitel 2 ist für a (Beschenkte) noch verhüllt.
    expect(view.coupons.find((c) => c.id === 'fixed-30')).toMatchObject({ chapter: 1, state: 'unlocked', text: ONE_CH.coupons.find((c) => c.id === 'fixed-30')!.text });
    const forA = (await sync(api, players.a.token, [], berlin(nextDay(last), '00:06:00'))).json;
    expect(forA.view.coupons.find((c) => c.id === 't2-fixed-10')).toMatchObject({ chapter: 2, state: 'veiled', text: null });
    // Ein ganzes Kapitel in der Sicht – weit unter dem, was ein Abgleich vertragen soll.
    expect(reply.text.length).toBeLessThan(64_000);

    // Die erste Aufgabe des neuen Kapitels lässt sich spielen, ihr Bauzug zählt von vorn.
    await playTask(api, players, noon(nextDay(last)), 'b', TWO);
    const after = (await sync(api, players.a.token, [], noon(nextDay(last)))).json.view;
    expect(after.done).toHaveLength(1);
    expect(activeTurn(after)).toMatchObject({ n: 1, chooser: TWO_CH.build.firstChooser });
  }, 60_000);

  it('wer am Wechseltag die letzte Szene ansieht, ist mit derselben Antwort im neuen Kapitel; veraltete Aktionen fallen heraus', async () => {
    const players = await pair(api, undefined, noon(START));
    const last = await finishChapter(players, START, true);
    const tomorrow = noon(nextDay(last));
    expect((await sync(api, players.a.token, [], tomorrow)).json.view.chapter).toBe(1);

    const old = (await sync(api, players.a.token, [], tomorrow)).json.view;
    const stalePlacement = old.placements[0]!;
    const reply = await sync(api, players.b.token, [action({ type: 'milestone.seen', milestone: ONE_CH.milestones.at(-1)! })], tomorrow);
    expect(reply.json.results.map((r) => r.outcome)).toEqual(['applied']);
    expect(reply.json.view.chapter).toBe(2);
    // Aus einer Warteschlange, die erst nach dem Wechsel ankommt: abgelehnt, sie verlässt die Warteschlange.
    const late = await sync(
      api,
      players.a.token,
      [action({ type: 'piece.move', pieceId: stalePlacement.pieceId, spotId: stalePlacement.spotId }), action({ type: 'milestone.seen', milestone: ONE_CH.milestones.at(-1)! })],
      tomorrow,
    );
    expect(late.json.results.map((r) => r.outcome)).toEqual(['rejected', 'rejected']);
    expect(late.json.view.chapter).toBe(2);
  }, 60_000);

  it('zwei gleichzeitige Abgleiche am Wechseltag: beide sind in Kapitel 2, es gibt genau einen Wechsel, der Schritt des einen bleibt', async () => {
    const players = await pair(api, undefined, noon(START));
    const last = await finishChapter(players, START);
    const tomorrow = noon(nextDay(last));
    // Der eine tut gleich den ersten Schritt an der ersten Aufgabe von Kapitel 2 (der Worker wechselt vor den Aktionen),
    // der andere gleichzeitig nur einen leeren Abgleich. Ob sich die beiden Anfragen dabei wirklich verschränken,
    // lässt sich über HTTP nicht erzwingen – den Schreibschutz selbst belegt der nächste Test an der Speicherschicht.
    const step = finishingSteps(TWO_CH.taskOrder[0]!, TWO_CH)[0]!;
    const quiet = otherSlot(step.slot);
    const [stepped, idle] = await Promise.all([
      sync(api, players[step.slot].token, [action(step.action)], tomorrow),
      sync(api, players[quiet].token, [], tomorrow),
    ]);
    expect(stepped.json.results.map((r) => r.outcome), stepped.text.slice(0, 300)).toEqual(['applied']);
    for (const reply of [stepped, idle]) expect(reply.json.view.chapter).toBe(2);
    const view = (await sync(api, players.a.token, [], tomorrow)).json.view;
    expect(view.past).toHaveLength(1);
    expect(view.task?.taskId).toBe(TWO_CH.taskOrder[0]);
    // Im gespeicherten Stand (die Sicht filtert den Fortschritt je Spieler) hat der eine seinen Schritt getan.
    const stored = await loadHouse(await api.db(), players.a.view.houseId);
    expect(stored!.state.task!.taskId).toBe(TWO_CH.taskOrder[0]);
    expect(hasActed(stored!.state.task!.progress, step.slot)).toBe(true);
  }, 60_000);

  it('ein Schreiber mit veraltetem Stand kann den Wechsel nicht zurückdrehen (Schreibschutz über rev)', async () => {
    // Zwei HTTP-Anfragen verschränken sich im Test nicht verlässlich; deshalb direkt an der Speicherschicht:
    // Beide lesen Kapitel 1, der erste schreibt den Wechsel, der zweite will danach seinen alten Stand schreiben.
    const players = await pair(api, undefined, noon(START));
    const last = await finishChapter(players, START);
    const tomorrow = noon(nextDay(last));
    const db = await api.db();
    const houseId = players.a.view.houseId;
    const [first, second] = [await loadHouse(db, houseId), await loadHouse(db, houseId)];
    expect(first!.rev).toBe(second!.rev);
    const switched = advance(first!.state, { content: TWO, now: tomorrow });
    expect(switched.chapter).toBe(2);
    expect(await saveHouse(db, first!, switched, 'a', [], tomorrow)).toBe(true);
    expect(await saveHouse(db, second!, second!.state, 'b', [], tomorrow)).toBe(false);
    const stored = await loadHouse(db, houseId);
    expect(stored!.state.chapter).toBe(2);
    expect(stored!.state.past).toHaveLength(1);
  }, 60_000);

  it('Frageformate über die Schnittstelle: Unpassendes wird abgelehnt, vor dem Aufdecken erfährt der andere nichts, danach Herzen und knowme.judge nach den Regeln', async () => {
    const players = await pair(api, undefined, noon(START));
    let day = nextDay(await finishChapter(players, START));
    const formats = FORMAT_QUESTIONS.map((q) => TWO_CH.tasks.find((t) => t.id === q.id)!);
    expect(formats.map((t) => (t.type === 'knowme' ? t.answer.kind : t.type))).toEqual(['choice', 'who', 'scale', 'rank', 'sentence']);
    for (const spec of formats) {
      const now = noon(day);
      const view = (await sync(api, players.b.token, [], now)).json.view;
      expect(view.task?.taskId, 'die Formate stehen vorn im Testkapitel').toBe(spec.id);
      // finishingSteps: a tippt richtig, b daneben (shared/autoplay.ts).
      const [first, second] = finishingSteps(spec.id, TWO_CH);
      expect([first!.slot, second!.slot]).toEqual(['a', 'b']);
      await applied(sync(api, players.a.token, [action(first!.action)], now), `${spec.id} a`);
      const hidden = await sync(api, players.b.token, [], now);
      expect(hidden.json.view.task?.progress, spec.id).toEqual({ type: 'knowme', mine: null, theirsSubmitted: true, theirs: null, hearts: [], judged: [] });
      const own = first!.action.type === 'knowme.submit' ? first!.action.own : null;
      // In der laufenden Aufgabe steht nichts von a (frühere Kapitel enthalten zu Recht aufgedeckte Antworten).
      expect(JSON.stringify(hidden.json.view.task), spec.id).not.toContain(JSON.stringify(own));
      // Eine Abgabe, die nicht zur Antwortart passt (die Antwortart der nächsten Frage bzw. eine Rangliste mit
      // doppeltem Ding), wird abgelehnt und verlässt die Warteschlange; die Aufgabe bleibt offen.
      const misfit: Record<string, KnowMeAnswer> = {
        choice: { kind: 'who', who: 'a' },
        who: { kind: 'scale', value: 5 },
        scale: { kind: 'rank', order: [0, 1, 2, 3] },
        rank: { kind: 'rank', order: [0, 0, 1, 2] },
        sentence: { kind: 'choice', option: 0 },
      };
      const kind = spec.type === 'knowme' ? spec.answer.kind : spec.type;
      const wrong = await sync(api, players.b.token, [action({ type: 'knowme.submit', taskId: spec.id, own: misfit[kind]!, guess: misfit[kind]! })], now);
      expect(wrong.json.results, `${spec.id}: ${wrong.text.slice(0, 200)}`).toMatchObject([{ outcome: 'rejected', reason: 'invalid' }]);
      expect(wrong.json.view.task?.completedAt, spec.id).toBeNull();
      const done = await applied(sync(api, players.b.token, [action(second!.action)], now), `${spec.id} b`);
      const progress = done.done.at(-1)!.progress;
      expect(progress.type === 'knowme' && progress.hearts, spec.id).toEqual(kind === 'sentence' ? [] : ['a']);
      // knowme.judge gilt nur für frei getippte Antworten.
      const judge = await sync(api, players.a.token, [action({ type: 'knowme.judge', taskId: spec.id, counts: true })], now);
      expect(judge.json.results[0], spec.id).toMatchObject(kind === 'sentence' ? { outcome: 'applied' } : { outcome: 'rejected', reason: 'invalid' });
      day = nextDay(day);
    }
  }, 60_000);

  it('der Morgen-Lauf wechselt das Kapitel, und beide bekommen "neue Aufgabe"', async () => {
    const players = await pair(api, undefined, noon(START));
    const inboxes = [] as (() => PushPayload[])[];
    for (const token of [players.a.token, players.b.token]) {
      const device = newDeviceKeys();
      const endpoint = service.endpoint(crypto.randomUUID());
      expect((await call(api, 'PUT', '/push/subscription', { token, body: { endpoint, keys: device.keys } })).status).toBe(200);
      inboxes.push(() => service.received.filter((push) => endpoint.endsWith(push.path)).map((push) => JSON.parse(decryptPush(push.body, device).toString('utf8')) as PushPayload));
    }
    const last = await finishChapter(players, START);
    const newTasks = (inbox: () => PushPayload[]) => inbox().filter((push) => push.kind === 'new_task');
    const before = inboxes.map((inbox) => newTasks(inbox).length);

    await api.harness.getWorker().scheduled({ cron: '0 6 * * *', scheduledTime: new Date(berlin(nextDay(last), '07:00:00')) });
    const deadline = Date.now() + 5000;
    while (inboxes.some((inbox, i) => newTasks(inbox).length <= before[i]!)) {
      if (Date.now() > deadline) throw new Error('keine Mitteilung "neue Aufgabe" nach dem Wechsel');
      await new Promise((tick) => setTimeout(tick, 20));
    }
    const row = await (await api.db()).prepare('SELECT state FROM houses WHERE id = ?').bind(players.a.view.houseId).first<{ state: string }>();
    const state = JSON.parse(row!.state) as { chapter: number; past: unknown[] };
    expect(state.chapter).toBe(2);
    expect(state.past).toHaveLength(1);
  }, 60_000);
});
