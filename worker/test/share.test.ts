// Notizen und Fotos über die echte Schnittstelle (Phase 9): der Worker mit Testkapitel, echtes workerd, echte D1.
// Das Foto liegt in Stücken in der Tabelle photos, nie im Stand; abrufbar ist es nur, wenn die eigene Sicht es nennt.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import withNext from '../../generated-next/content-rules.json';
import type { ApiError, PhotoResponse } from '../../shared/api.ts';
import { FORMAT_QUESTIONS, SHARE_TASKS } from '../../scripts/test-chapter.ts';
import { TEST_JPEG, TEST_JPEG_SIZE } from '../../shared/autoplay.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { HouseState, Slot } from '../../shared/model.ts';
import { PHOTO_CHUNK_CHARS, PHOTO_TARGET_BYTES } from '../../shared/share.ts';
import { nextDay } from '../../shared/time.ts';
import { action, call, noon, ORIGIN, type Pair, pair, playTask, sync } from './client.ts';
import { finishChapters, realChapterCount } from './chapter-play.ts';
import { type LocalApi, NEXT_CONFIG, startLocalApi } from './local-api.ts';

const TWO = withNext as unknown as RulesContent;
/** Winter: Kapitel 1 liegt ganz vor der Zeitumstellung (noon() rechnet mit +01:00), siehe chapters.test.ts. */
const START = '2027-01-04';
const [PHOTO_TASK, NOTE_TASK] = SHARE_TASKS as [(typeof SHARE_TASKS)[number], (typeof SHARE_TASKS)[number]];
/** Was ein Abgleich über das größte Foto hinaus tragen darf (steht in app.ts als MAX_SYNC_BODY_CHARS). */
const SYNC_BODY_SLACK = 100_000;
/** Ein UTF-16-Zeichen belegt in UTF-8 höchstens so viele Bytes. */
const MAX_UTF8_PER_CHAR = 3;

/**
 * Die Speicherschicht des Workers direkt (wie in chapters.test.ts): Ihre Typen gelten nur unter worker/tsconfig.json,
 * deshalb ohne statischen Import, mit dem nötigen Ausschnitt.
 */
interface PhotoStore {
  loadHouse(db: unknown, id: string): Promise<{ id: string; code: string; rev: string; state: HouseState } | null>;
  saveHouse(db: unknown, house: { id: string; code: string; rev: string; state: HouseState }, next: HouseState, slot: Slot, seen: unknown[], now: string, photos: { id: string; jpeg: string }[]): Promise<boolean>;
  loadPhoto(db: unknown, houseId: string, id: string): Promise<string | null>;
}
const STORE_MODULE = '../src/store.ts';
const { loadHouse, saveHouse, loadPhoto } = (await import(STORE_MODULE)) as PhotoStore;

let api: LocalApi;
beforeAll(async () => {
  api = await startLocalApi({ origin: ORIGIN, config: NEXT_CONFIG });
});
afterAll(async () => {
  await api.close();
});

/** Ein gültig aussehendes JPEG (base64 mit JPEG-Anfang, Länge durch 4 teilbar) aus Zufallsbytes: so fällt jede Vertauschung der Stücke auf. */
function fakeJpeg(bytes: number): string {
  expect(bytes % 3, 'ohne Auffüllung ist die Länge ein Vielfaches von 4').toBe(0);
  return '/9j/' + randomBytes(bytes).toString('base64').slice(4);
}

const photoRows = async (houseId: string, id?: string) => {
  const db = await api.db();
  const row = id
    ? await db.prepare('SELECT COUNT(*) AS n, MAX(LENGTH(data)) AS longest FROM photos WHERE house_id = ? AND id = ?').bind(houseId, id).first<{ n: number; longest: number | null }>()
    : await db.prepare('SELECT COUNT(*) AS n, MAX(LENGTH(data)) AS longest FROM photos WHERE house_id = ?').bind(houseId).first<{ n: number; longest: number | null }>();
  return { n: row!.n, longest: row!.longest ?? 0 };
};

const getPhoto = (token: string | undefined, id: string, now?: string) => call<PhotoResponse & Partial<ApiError>>(api, 'GET', `/photos/${id}`, { token, now });

describe('Notizen und Fotos', () => {
  let players: Pair;
  let photoDay: string;
  const houseId = () => players.a.view.houseId;

  beforeAll(async () => {
    players = await pair(api, undefined, noon(START));
    // Das Testkapitel folgt auf die echten Kapitel und beginnt mit den Frageformaten; die Foto-Aufgabe folgt darauf.
    let day = nextDay(await finishChapters(api, TWO, players, START, realChapterCount(TWO)));
    for (let i = 0; i < FORMAT_QUESTIONS.length; i++) {
      await playTask(api, players, noon(day), 'b', TWO);
      day = nextDay(day);
    }
    photoDay = day;
    const view = (await sync(api, players.a.token, [], noon(photoDay))).json.view;
    expect(view.task?.taskId).toBe(PHOTO_TASK.id);
  }, 90_000);

  it('ein Foto landet in Stücken in photos und wird dem Absender unverändert zurückgegeben; der Partner bekommt es erst nach eigener Abgabe', async () => {
    const now = noon(photoDay);
    const small = fakeJpeg(PHOTO_TARGET_BYTES);
    const big = fakeJpeg(LIMITS.photoBytes);
    const idA = crypto.randomUUID();
    const idB = crypto.randomUUID();
    const made = (id: string, jpeg: string, text: string | null) => action({ type: 'share.submit', taskId: PHOTO_TASK.id, text, photo: { id, ...TEST_JPEG_SIZE, jpeg } });

    expect((await getPhoto(players.a.token, idA, now)).status, 'vor der Abgabe gibt es nichts').toBe(404);

    const sentA = made(idA, small, 'The sky over A');
    const first = await sync(api, players.a.token, [sentA], now);
    expect(first.json.results, first.text.slice(0, 300)).toMatchObject([{ outcome: 'applied' }]);
    // Antwort und Stand tragen nur den Verweis, nie das Bild.
    expect(first.text).not.toContain(small.slice(100, 300));

    const stored = await photoRows(houseId(), idA);
    expect(stored.n).toBe(Math.ceil(small.length / PHOTO_CHUNK_CHARS));
    expect(stored.longest).toBeLessThanOrEqual(PHOTO_CHUNK_CHARS);
    expect(stored.longest, 'D1 erlaubt je Anweisung höchstens 100 KB').toBeLessThan(100_000);

    const own = await getPhoto(players.a.token, idA, now);
    expect(own.status).toBe(200);
    expect(own.json).toEqual({ id: idA, jpeg: small });
    expect(own.headers.get('Cache-Control')).toBe('no-store');

    // Der Partner hat noch nicht abgegeben: das Foto ist für ihn verborgen – dieselbe Antwort wie für eine ausgedachte id.
    const hidden = await getPhoto(players.b.token, idA, now);
    const invented = await getPhoto(players.b.token, crypto.randomUUID(), now);
    expect(hidden.status).toBe(404);
    expect({ status: hidden.status, text: hidden.text }).toEqual({ status: invented.status, text: invented.text });
    expect(hidden.text).not.toContain(small.slice(100, 300));

    // Dieselbe Aktion noch einmal: duplicate, nichts wird doppelt geschrieben. Dieselbe Foto-id unter neuer Aktions-id: abgelehnt.
    // (Je Abgleich nur ein Foto: zwei vollgroße passen nicht in einen Körper.)
    const again = await sync(api, players.a.token, [sentA], now);
    expect(again.json.results, again.text.slice(0, 300)).toMatchObject([{ outcome: 'duplicate' }]);
    expect((await photoRows(houseId(), idA)).n).toBe(stored.n);
    const reused = await sync(api, players.a.token, [made(idA, small, null)], now);
    expect(reused.json.results, reused.text.slice(0, 300)).toMatchObject([{ outcome: 'rejected' }]);
    expect((await photoRows(houseId(), idA)).n).toBe(stored.n);

    // b schickt das größte erlaubte Foto: Es braucht mehr Stücke, jedes bleibt unter der Grenze.
    const second = await sync(api, players.b.token, [made(idB, big, null)], now);
    expect(second.json.results, second.text.slice(0, 300)).toMatchObject([{ outcome: 'applied' }]);
    expect(second.json.view.task?.completedAt).not.toBeNull();
    const storedB = await photoRows(houseId(), idB);
    expect(storedB.n).toBe(Math.ceil(big.length / PHOTO_CHUNK_CHARS));
    expect(storedB.longest).toBeLessThan(100_000);

    // Jetzt sind beide Beiträge für beide sichtbar.
    expect((await getPhoto(players.b.token, idA, now)).json).toEqual({ id: idA, jpeg: small });
    expect((await getPhoto(players.a.token, idB, now)).json).toEqual({ id: idB, jpeg: big });
    expect((await getPhoto(players.b.token, idB, now)).json).toEqual({ id: idB, jpeg: big });

    // Im gespeicherten Stand steht der Verweis, aber kein Bild.
    const row = await (await api.db()).prepare('SELECT state FROM houses WHERE id = ?').bind(houseId()).first<{ state: string }>();
    expect(row!.state).toContain(idA);
    expect(row!.state).not.toContain(small.slice(100, 300));
    expect(row!.state).not.toContain(big.slice(100, 300));

    // Das Foto eines anderen Hauses bleibt dort: dasselbe 404 wie für jede ausgedachte id.
    const other = await pair(api, undefined, now);
    const foreign = await getPhoto(other.a.token, idA, now);
    const foreignInvented = await getPhoto(other.a.token, crypto.randomUUID(), now);
    expect({ status: foreign.status, text: foreign.text }).toEqual({ status: foreignInvented.status, text: foreignInvented.text });
    expect(foreign.status).toBe(404);
    expect(foreign.text).not.toContain(small.slice(100, 300));
  }, 60_000);

  it('Zugriffsschutz und Schreibweise der id: ohne Token 401, falsche Herkunft 403, ungültige id wie jede unbekannte, Preflight erlaubt GET', async () => {
    const now = noon(photoDay);
    const id = crypto.randomUUID();
    expect((await getPhoto(undefined, id, now)).status).toBe(401);
    expect((await getPhoto('kein-token', id, now)).status).toBe(401);
    expect((await call(api, 'GET', `/photos/${id}`, { token: players.a.token, origin: 'https://evil.example', now })).status).toBe(403);
    const invented = await getPhoto(players.a.token, crypto.randomUUID(), now);
    for (const malformed of ['kurz', 'a'.repeat(65), 'mit%20leerzeichen', `${id}.jpg`]) {
      const reply = await getPhoto(players.a.token, malformed, now);
      expect({ status: reply.status, text: reply.text }, malformed).toEqual({ status: invented.status, text: invented.text });
    }
    const preflight = await call(api, 'OPTIONS', `/photos/${id}`, { origin: ORIGIN });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('GET');
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  it('die Notiz nur für a: kein Foto abrufbar, eine Notiz mit Foto wird abgelehnt und lässt keine Zeile zurück', async () => {
    const now = noon(nextDay(photoDay));
    const before = (await photoRows(houseId())).n;
    expect(before, 'das Foto der Vortags-Aufgabe liegt noch da').toBeGreaterThan(0);
    const view = (await sync(api, players.a.token, [], now)).json.view;
    expect(view.task?.taskId).toBe(NOTE_TASK.id);

    const note = (slot: 'a' | 'b', text: string | null, photoId?: string) =>
      sync(api, players[slot].token, [action({ type: 'share.submit', taskId: NOTE_TASK.id, text, photo: photoId ? { id: photoId, ...TEST_JPEG_SIZE, jpeg: TEST_JPEG } : null })], now);

    // b trägt hier nichts bei.
    expect((await note('b', 'not my note')).json.results).toMatchObject([{ outcome: 'rejected', reason: 'forbidden' }]);
    // Eine Notiz mit Foto passt nicht zur Aufgabe.
    const photoId = crypto.randomUUID();
    expect((await note('a', 'a note', photoId)).json.results).toMatchObject([{ outcome: 'rejected', reason: 'invalid' }]);
    expect((await photoRows(houseId(), photoId)).n).toBe(0);
    expect((await getPhoto(players.a.token, photoId, now)).status).toBe(404);

    const done = await note('a', 'Pho on Sunday');
    expect(done.json.results).toMatchObject([{ outcome: 'applied' }]);
    expect(done.json.view.task?.completedAt).not.toBeNull();
    // Die Notiz steht in der Sicht (für beide), Fotos kamen keine dazu.
    expect((await sync(api, players.b.token, [], now)).json.view.task?.progress).toMatchObject({ type: 'share', theirs: { text: 'Pho on Sunday', photo: null } });
    expect((await photoRows(houseId())).n).toBe(before);
    for (const slot of ['a', 'b'] as const) expect((await getPhoto(players[slot].token, `${NOTE_TASK.id}-a`, now)).status).toBe(404);
    // Die Fotos der erledigten Aufgabe bleiben für beide abrufbar.
    const doneView = (await sync(api, players.b.token, [], now)).json.view;
    const doneProgress = doneView.done.find((d) => d.taskId === PHOTO_TASK.id)!.progress;
    expect(doneProgress.type === 'share' && Object.values(doneProgress.entries).every((e) => e.photo !== null)).toBe(true);
    if (doneProgress.type !== 'share') throw new Error('Foto-Aufgabe erwartet');
    for (const entry of Object.values(doneProgress.entries)) {
      for (const slot of ['a', 'b'] as const) {
        const fetched = await getPhoto(players[slot].token, entry.photo!.id, now);
        expect(fetched.status, `${slot} holt ${entry.photo!.id}`).toBe(200);
        expect(fetched.json.jpeg.startsWith('/9j/')).toBe(true);
      }
    }
  }, 60_000);
});

describe('Größe der Anfragen', () => {
  it('/sync nimmt ein Foto samt Rand an, lehnt aber alles darüber mit 413 ab; die anderen Routen behalten ihre Grenze', async () => {
    const players = await pair(api, undefined, noon(START));
    const limit = LIMITS.photoChars + SYNC_BODY_SLACK;
    const over = await call<ApiError>(api, 'POST', '/sync', { token: players.a.token, body: { actions: [], pad: 'x'.repeat(limit) } });
    expect(over.status).toBe(413);
    expect(over.json.error).toBe('bad_request');
    // Weit darüber – schon der Kopf Content-Length verrät es, der Körper wird nicht gelesen.
    const far = await call<ApiError>(api, 'POST', '/sync', { token: players.a.token, body: { actions: [], pad: 'x'.repeat(limit * MAX_UTF8_PER_CHAR) } });
    expect(far.status).toBe(413);
    expect(far.json.error).toBe('bad_request');
    // Knapp darunter wird gelesen und gegen das Schema geprüft (hier: unbekanntes Feld).
    const under = await call<ApiError>(api, 'POST', '/sync', { token: players.a.token, body: { actions: [], pad: 'x'.repeat(limit - 100) } });
    expect(under.status).toBe(400);
    // Ohne Token kommt keine Anfrage so weit, dass der Körper gelesen würde.
    expect((await call(api, 'POST', '/sync', { body: { actions: [], pad: 'x'.repeat(limit) } })).status).toBe(401);
    // Die übrigen Routen blieben bei der alten, kleinen Grenze.
    const small = await call<ApiError>(api, 'POST', '/houses', { body: { name: 'x'.repeat(100_001) } });
    expect(small.status).toBe(413);
  });
});

describe('Schreibschutz der Fotos', () => {
  it('ein Schreiber mit veraltetem Stand legt kein Stück ab; der Gewinner schreibt alle, loadPhoto fügt sie in der richtigen Reihenfolge zusammen', async () => {
    // Zwei HTTP-Anfragen verschränken sich im Test nicht verlässlich; deshalb direkt an der Speicherschicht (wie in chapters.test.ts).
    const players = await pair(api, undefined, noon(START));
    const db = await api.db();
    const houseId = players.a.view.houseId;
    const [first, second] = [await loadHouse(db, houseId), await loadHouse(db, houseId)];
    expect(first!.rev).toBe(second!.rev);
    const winner = { id: 'winner-photo', jpeg: fakeJpeg(PHOTO_TARGET_BYTES) };
    const loser = { id: 'loser-photo', jpeg: fakeJpeg(PHOTO_TARGET_BYTES) };
    const now = noon(START);
    expect(await saveHouse(db, first!, first!.state, 'a', [], now, [winner])).toBe(true);
    expect(await saveHouse(db, second!, second!.state, 'b', [], now, [loser])).toBe(false);
    expect((await photoRows(houseId, winner.id)).n).toBe(Math.ceil(winner.jpeg.length / PHOTO_CHUNK_CHARS));
    expect((await photoRows(houseId, loser.id)).n, 'der Verlierer hinterlässt nichts').toBe(0);
    expect(await loadPhoto(db, houseId, winner.id)).toBe(winner.jpeg);
    expect(await loadPhoto(db, houseId, loser.id)).toBeNull();
    // Die Stücke gehören zu ihrem Haus.
    expect(await loadPhoto(db, 'anderes-haus', winner.id)).toBeNull();
  });
});
