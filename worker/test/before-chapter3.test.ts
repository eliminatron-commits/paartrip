// Zwei Kapitel zurück, über die echte Schnittstelle: Ein Haus, wie es kurz vor dem Ende der Reise in D1 liegt
// (shared/fixtures/house-before-chapter3.json, ein ausgedachtes Paar), wird zu Ende gespielt und kommt in ein drittes
// Kapitel. Danach ist alles aus Kapitel 1 und 2 noch da und benutzbar: Gutscheine einlösen, über einen alten Tipp
// entscheiden, Fotos holen – auch auf einem neu verbundenen Telefon. Das dritte Kapitel ist das nächste, das die Inhalte
// kennen: heute das Testkapitel (generated-next/), später das echte Kapitel 3.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import withNext from '../../generated-next/content-rules.json';
import type { ApiError, EnterHouseResponse, PhotoResponse, RelinkResponse } from '../../shared/api.ts';
import { finishingSteps, TEST_JPEG } from '../../shared/autoplay.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import fixture from '../../shared/fixtures/house-before-chapter3.json';
import type { HouseView, Slot } from '../../shared/model.ts';
import { otherSlot } from '../../shared/model.ts';
import { hasActed } from '../../shared/rules.ts';
import { chunks, visiblePhotoIds } from '../../shared/share.ts';
import { nextDay } from '../../shared/time.ts';
import { applied, finishChapter } from './chapter-play.ts';
import { action, call, noon, ORIGIN, type Pair, pair, sync } from './client.ts';
import { type LocalApi, NEXT_CONFIG, startLocalApi } from './local-api.ts';

const content = withNext as unknown as RulesContent;
const [one, trip, three] = content.chapters as [RulesContent['chapters'][number], RulesContent['chapters'][number], RulesContent['chapters'][number]];
const SLOTS: Slot[] = ['a', 'b'];
const before = fixture.running;
/** Der Tag des Altstands (Sommerzeit; `noon` rechnet mit Winterzeit – mittags ist es in beiden Fällen derselbe Kalendertag). */
const TODAY = before.now.slice(0, 10);

let api: LocalApi;
let players: Pair;
/** Der erste Tag des dritten Kapitels; gesetzt vom ersten Test. */
let now: string;

const viewOf = async (slot: Slot, at = now): Promise<HouseView> => (await sync(api, players[slot].token, [], at)).json.view;
const act = (slot: Slot, body: Parameters<typeof action>[0], what: string) => applied(sync(api, players[slot].token, [action(body)], now), what);
const photo = (token: string, id: string) => call<PhotoResponse & Partial<ApiError>>(api, 'GET', `/photos/${id}`, { token, now });
/** Die Fotos aus dem Altstand: Nur ihre Verweise stehen dort, die Bilder legt der Test dazu. */
const oldPhotos = before.state.done.flatMap((d) => Object.values((d.progress as { entries?: Record<string, { photo: { id: string } | null }> }).entries ?? {}).flatMap((entry) => (entry.photo ? [entry.photo.id] : [])));

beforeAll(async () => {
  api = await startLocalApi({ origin: ORIGIN, config: NEXT_CONFIG });
  players = await pair(api, ['Mira', 'Tom'], before.now);
  const { houseId } = players.a.view;
  const db = await api.db();
  await db.prepare('UPDATE houses SET state = ? WHERE id = ?').bind(JSON.stringify({ ...before.state, id: houseId }), houseId).run();
  for (const id of oldPhotos) {
    for (const [part, data] of chunks(TEST_JPEG).entries()) {
      await db.prepare('INSERT INTO photos (house_id, id, part, data, created_at) VALUES (?, ?, ?, ?, ?)').bind(houseId, id, part, data, before.now).run();
    }
  }
});
afterAll(async () => {
  await api.close();
});

describe('Kapitel 1 und 2, wenn das dritte Kapitel begonnen hat', () => {
  it('stehen beide vollständig in `past` – so, wie sie am letzten Tag der Reise aussahen', async () => {
    // Mira hat am Tag des Altstands schon geantwortet; Tom sieht nur, dass, nicht was.
    const [mira, tom] = await Promise.all(SLOTS.map((slot) => viewOf(slot, noon(TODAY))));
    expect(mira!.task!.progress).toMatchObject({ type: 'knowme', theirsSubmitted: false });
    expect(tom!.task!.progress).toMatchObject({ type: 'knowme', mine: null, theirsSubmitted: true, theirs: null });
    const rest = finishingSteps(tom!.task!.taskId, trip, SLOTS.filter((slot) => slot === 'a' && hasActed(before.state.task.progress as never, 'a')));
    expect(rest.map((step) => step.slot)).toEqual(['b']);
    await applied(sync(api, players.b.token, [action(rest[0]!.action)], noon(TODAY)), 'Tom antwortet');

    const last = await finishChapter(api, content, players, nextDay(TODAY));
    const end = { a: await viewOf('a', noon(last)), b: await viewOf('b', noon(last)) };
    expect(end.a.chapter).toBe(2);
    expect(end.a.done).toHaveLength(trip.tasks.length);

    now = noon(nextDay(last));
    for (const slot of SLOTS) {
      const view = await viewOf(slot);
      expect(view.chapter, slot).toBe(three.number);
      expect(view.past.map((p) => p.number), slot).toEqual([one.number, trip.number]);
      expect(view.past[0], `${slot}: Kapitel 1`).toEqual(end[slot].past[0]);
      expect(view.past[1], `${slot}: Kapitel 2`).toMatchObject({ done: end[slot].done, placements: end[slot].placements, milestones: end[slot].milestones });
      expect(view.past[1]!.done.slice(0, before.state.done.length), `${slot}: der Altstand`).toEqual(before.state.done);
      expect(view.coupons.filter((c) => c.chapter < three.number), `${slot}: Gutscheine`).toEqual(end[slot].coupons);
    }
  }, 120_000);

  it('ein angefragter Gutschein aus Kapitel 1 lässt sich bestätigen, feste und geheime aus beiden Kapiteln einlösen', async () => {
    const { coupons } = await viewOf('a');
    const asked = coupons.find((c) => c.chapter === 1 && c.state === 'unlocked' && c.redeemRequestedAt !== null)!;
    await act(asked.from, { type: 'coupon.confirmRedeem', couponId: asked.id }, 'angefragten Gutschein bestätigen');

    for (const chapter of [1, 2]) {
      for (const kind of ['fixed', 'secret'] as const) {
        const coupon = coupons.find((c) => c.chapter === chapter && c.kind === kind && c.state === 'unlocked' && c.redeemRequestedAt === null)!;
        expect(coupon, `offener Gutschein (${kind}) aus Kapitel ${chapter}`).toBeDefined();
        await act(coupon.to, { type: 'coupon.requestRedeem', couponId: coupon.id }, `${coupon.id} anfragen`);
        await act(coupon.from, { type: 'coupon.confirmRedeem', couponId: coupon.id }, `${coupon.id} bestätigen`);
        for (const slot of SLOTS) expect((await viewOf(slot)).coupons.find((c) => c.id === coupon.id), `${slot}: ${coupon.id}`).toMatchObject({ state: 'redeemed', redeemedAt: now, text: coupon.text });
      }
    }
  });

  it('eine offene Entscheidung über einen frei getippten Tipp ist in beiden Kapiteln noch möglich', async () => {
    for (const number of [1, 2]) {
      const chapter = content.chapters[number - 1]!;
      const isFree = (id: string) => ['text', 'sentence'].includes((chapter.tasks.find((t) => t.id === id) as { answer?: { kind: string } }).answer?.kind ?? '');
      const record = async () => (await viewOf('a')).past.find((p) => p.number === number)!;
      const open = (await record()).done.find((d) => d.progress.type === 'knowme' && isFree(d.taskId) && !d.progress.judged.includes('a'))!;
      expect(open, `offene Entscheidung in Kapitel ${number}`).toBeDefined();
      await act('a', { type: 'knowme.judge', taskId: open.taskId, counts: true }, `über ${open.taskId} entscheiden`);
      // Mira lässt den Tipp gelten: Tom bekommt das Herz, alles andere bleibt.
      const after = (await record()).done.find((d) => d.taskId === open.taskId)!;
      expect(after.progress).toMatchObject({ judged: expect.arrayContaining(['a']), hearts: expect.arrayContaining([otherSlot('a')]) });
      expect({ ...after, progress: { ...after.progress, judged: null, hearts: null } }).toEqual({ ...open, progress: { ...open.progress, judged: null, hearts: null } });
    }
  });

  it('jedes Foto der Reise kommt noch an, auf beiden Telefonen – und auch auf einem neu verbundenen', async () => {
    const view = await viewOf('b');
    const ids = [...visiblePhotoIds(view)];
    expect(ids).toEqual(expect.arrayContaining(oldPhotos));
    for (const slot of SLOTS) {
      for (const id of ids) expect(await photo(players[slot].token, id), `${slot}: ${id}`).toMatchObject({ status: 200, json: { id, jpeg: TEST_JPEG } });
    }

    // Tom hat sein Telefon verloren; Mira stellt ihm einen Code aus. Auf dem neuen ist alles wieder da.
    const made = await call<RelinkResponse>(api, 'POST', '/relink', { token: players.a.token, now });
    expect(made.status).toBe(201);
    const back = await call<EnterHouseResponse>(api, 'POST', '/houses/join', { body: { code: made.json.code, name: 'Tom' }, now });
    expect(back.status).toBe(201);
    const again = (await sync(api, back.json.token, [], now)).json.view;
    expect(again.past).toEqual(view.past);
    expect(again.coupons).toEqual(view.coupons);
    for (const id of ids) expect((await photo(back.json.token, id)).status, `neues Telefon: ${id}`).toBe(200);
  });
});
