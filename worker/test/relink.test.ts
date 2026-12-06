// Neu verbinden gegen den lokal gestarteten Worker: Wer die App verloren hat (ohne Sicherung), kommt mit einem
// Code vom Partner auf seinen alten Platz zurück – mit allem, was im Haus ist. Das alte Telefon ist danach abgemeldet.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiError, EnterHouseResponse, RelinkResponse } from '../../shared/api.ts';
import { action, call, noon, ORIGIN, type Pair, pair, playTasks, sync } from './client.ts';
import { type LocalApi, startLocalApi } from './local-api.ts';
import { type FakePushService, newDeviceKeys, startFakePushService } from './receive.ts';

let api: LocalApi;
let service: FakePushService;

beforeAll(async () => {
  [api, service] = await Promise.all([startLocalApi({ origin: ORIGIN }), startFakePushService()]);
});
afterAll(async () => {
  await Promise.all([api.close(), service.close()]);
});

/** Erster Spieltag der gestellten Uhr. */
const START = '2027-03-01';
const NOW = noon(START);
const HOUR = 3_600_000;

/**
 * Die Speicherschicht des Workers direkt. Ihre Typen gelten nur unter worker/tsconfig.json (Cloudflare-Typen,
 * die sich mit denen von Node und DOM stoßen) – deshalb hier ohne statischen Import, mit dem nötigen Ausschnitt.
 */
interface RelinkStore {
  findRelink(db: unknown, code: string, now: string): Promise<{ houseId: string; slot: string } | null>;
  claimRelink(db: unknown, target: { houseId: string; slot: string }, code: string, tokenHash: string, now: string): Promise<boolean>;
}
const STORE_MODULE = '../src/store.ts';
const { findRelink, claimRelink } = (await import(STORE_MODULE)) as RelinkStore;
const later = (hours: number, from = NOW) => new Date(Date.parse(from) + hours * HOUR).toISOString();

function relink(token: string | undefined, now = NOW) {
  return call<RelinkResponse & ApiError>(api, 'POST', '/relink', { token, now });
}

function claim(code: string, name = 'Somebody', now = NOW) {
  return call<EnterHouseResponse & ApiError>(api, 'POST', '/houses/join', { body: { code, name }, now });
}

async function devicesOf(houseId: string): Promise<string[]> {
  const { results } = await (await api.db()).prepare('SELECT slot FROM devices WHERE house_id = ? ORDER BY slot').bind(houseId).all<{ slot: string }>();
  return results.map((row) => row.slot);
}

async function newPair(): Promise<Pair> {
  return pair(api, ['Ada', 'Bao'], NOW);
}

describe('Neu verbinden', () => {
  it('A stellt einen Code für B aus; B zieht damit auf einem leeren Telefon wieder ein – alles ist noch da, das alte Telefon ist abgemeldet', async () => {
    const players = await newPair();
    const day = await playTasks(api, players, 2, START);
    await sync(api, players.a.token, [action({ type: 'coupon.deposit', text: 'A secret from Ada' })], noon(day));
    const before = (await sync(api, players.b.token, [], noon(day))).json.view;

    const made = await relink(players.a.token, noon(day));
    expect(made.status).toBe(201);
    expect(made.json.code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(made.json.expiresAt).toBe(later(24, noon(day)));

    // Eingetippt wie im Formular: klein und mit Bindestrich.
    const typed = `${made.json.code.slice(0, 4)}-${made.json.code.slice(4)}`.toLowerCase();
    const back = await claim(typed, 'Bao', noon(day));
    expect(back.status).toBe(201);
    expect(back.json.view).toMatchObject({ you: 'b', houseId: players.a.view.houseId });
    expect(back.json.token).not.toBe(players.b.token);

    // Dieselbe Sicht wie vorher – Aufgaben, Haus, Gutscheine, Erinnerungen.
    const after = (await sync(api, back.json.token, [], noon(day))).json.view;
    expect(after).toEqual(before);

    // Das alte Telefon von B ist abgemeldet, A spielt weiter wie bisher.
    const old = await sync(api, players.b.token, [], noon(day));
    expect(old.status).toBe(401);
    expect((old.json as unknown as ApiError).error).toBe('unauthorized');
    expect((await sync(api, players.a.token, [], noon(day))).status).toBe(200);
    expect(await devicesOf(players.a.view.houseId)).toEqual(['a', 'b']);
  });

  it('B kann genauso einen Code für A ausstellen', async () => {
    const players = await newPair();
    const made = await relink(players.b.token);
    expect(made.status).toBe(201);
    const back = await claim(made.json.code, 'Ada');
    expect(back.status).toBe(201);
    expect(back.json.view).toMatchObject({ you: 'a', players: { a: { name: 'Ada' }, b: { name: 'Bao' } } });
    expect((await sync(api, players.a.token)).status).toBe(401);
    expect((await sync(api, players.b.token)).status).toBe(200);
  });

  it('der eingegebene Name ändert nichts: Der Platz behält seinen Namen', async () => {
    const players = await newPair();
    const made = await relink(players.a.token);
    const back = await claim(made.json.code, 'Someone else');
    expect(back.json.view.players).toMatchObject({ a: { name: 'Ada' }, b: { name: 'Bao' } });
  });

  it('der Code gilt nur einmal', async () => {
    const players = await newPair();
    const made = await relink(players.a.token);
    const first = await claim(made.json.code);
    expect(first.status).toBe(201);
    const second = await claim(made.json.code);
    expect(second.status).toBe(404);
    expect(second.json.error).toBe('invalid_code');
    // Wer zuerst eingelöst hat, bleibt drin.
    expect((await sync(api, first.json.token)).status).toBe(200);
  });

  it('der Code gilt 24 Stunden', async () => {
    const early = await newPair();
    const inTime = await relink(early.a.token);
    expect((await claim(inTime.json.code, 'Bao', later(24 - 1 / 60))).status).toBe(201);

    const late = await newPair();
    const tooLate = await relink(late.a.token);
    const reply = await claim(tooLate.json.code, 'Bao', later(24));
    expect(reply.status).toBe(404);
    expect(reply.json.error).toBe('invalid_code');
    // Nichts hat sich geändert: Das bisherige Telefon von B ist weiter verbunden.
    expect((await sync(api, late.b.token, [], later(24))).status).toBe(200);
  });

  it('ein neuer Code ersetzt den vorigen', async () => {
    const players = await newPair();
    const first = await relink(players.a.token);
    const second = await relink(players.a.token);
    expect(second.json.code).not.toBe(first.json.code);
    expect((await claim(first.json.code)).json.error).toBe('invalid_code');
    expect((await sync(api, players.b.token)).status).toBe(200);
    expect((await claim(second.json.code)).status).toBe(201);
  });

  it('vor dem Einzug des Partners gibt es keinen Code', async () => {
    const a = await call<EnterHouseResponse>(api, 'POST', '/houses', { body: { name: 'Ada' }, now: NOW });
    const reply = await relink(a.json.token);
    expect(reply.status).toBe(409);
    expect(reply.json.error).toBe('no_partner');
  });

  it('ohne gültiges Token und von fremder Adresse gibt es keinen Code', async () => {
    expect((await relink(undefined)).status).toBe(401);
    expect((await relink('not-a-real-token-0000000000000000000000000')).status).toBe(401);
    const players = await newPair();
    const foreign = await call(api, 'POST', '/relink', { token: players.a.token, origin: 'https://example.com' });
    expect(foreign.status).toBe(403);
  });

  it('die Push-Anmeldung des alten Telefons fällt weg, die des Partners bleibt', async () => {
    const players = await newPair();
    for (const token of [players.a.token, players.b.token]) {
      const subscribed = await call(api, 'PUT', '/push/subscription', { token, body: { endpoint: service.endpoint(crypto.randomUUID()), keys: newDeviceKeys().keys } });
      expect(subscribed.status).toBe(200);
    }
    const made = await relink(players.a.token);
    expect((await claim(made.json.code)).status).toBe(201);

    const { results } = await (await api.db())
      .prepare('SELECT slot FROM push_subscriptions WHERE house_id = ?')
      .bind(players.a.view.houseId)
      .all<{ slot: string }>();
    expect(results.map((row) => row.slot)).toEqual(['a']);
  });

  it('von zwei gleichzeitigen Einlösungen gewinnt genau eine', async () => {
    const players = await newPair();
    const made = await relink(players.a.token);
    const replies = await Promise.all([claim(made.json.code), claim(made.json.code)]);
    expect(replies.map((r) => r.status).sort()).toEqual([201, 404]);
    const winner = replies.find((r) => r.status === 201);
    expect((await sync(api, winner?.json.token ?? '')).status).toBe(200);
    expect(await devicesOf(players.a.view.houseId)).toEqual(['a', 'b']);
  });

  // Über HTTP lassen sich zwei Einlösungen nicht verlässlich so verschränken, dass beide den Code noch gültig
  // lesen. Deshalb hier direkt an der Speicherschicht: Gelesen ist gelesen – eingelöst wird trotzdem höchstens
  // einmal, und ein inzwischen ersetzter oder abgelaufener Code nimmt dem alten Telefon nichts weg.
  it('ein schon gelesener Code wird höchstens einmal eingelöst; ersetzt oder abgelaufen ändert er nichts', async () => {
    const db = await api.db();
    const hashesOf = async (houseId: string) =>
      (await db.prepare('SELECT token_hash FROM devices WHERE house_id = ? AND slot = ?').bind(houseId, 'b').all<{ token_hash: string }>()).results.map((r) => r.token_hash);

    // Zweimal mit demselben gelesenen Ziel: nur der erste gewinnt, sein Gerät bleibt.
    const twice = await newPair();
    const code = (await relink(twice.a.token)).json.code;
    const target = await findRelink(db, code, NOW);
    expect(target).toEqual({ houseId: twice.a.view.houseId, slot: 'b' });
    expect(await claimRelink(db, target!, code, 'hash-first', NOW)).toBe(true);
    expect(await claimRelink(db, target!, code, 'hash-second', NOW)).toBe(false);
    expect(await hashesOf(twice.a.view.houseId)).toEqual(['hash-first']);

    // Zwischen Lesen und Einlösen ersetzt: Das bisherige Telefon samt Push-Anmeldung bleibt.
    const replaced = await newPair();
    await call(api, 'PUT', '/push/subscription', { token: replaced.b.token, body: { endpoint: service.endpoint(crypto.randomUUID()), keys: newDeviceKeys().keys } });
    const old = (await relink(replaced.a.token)).json.code;
    const read = await findRelink(db, old, NOW);
    await relink(replaced.a.token);
    expect(await claimRelink(db, read!, old, 'hash-late', NOW)).toBe(false);
    expect((await sync(api, replaced.b.token)).status).toBe(200);
    const pushes = await db.prepare('SELECT slot FROM push_subscriptions WHERE house_id = ?').bind(replaced.a.view.houseId).all<{ slot: string }>();
    expect(pushes.results.map((r) => r.slot)).toEqual(['b']);

    // Zwischen Lesen und Einlösen abgelaufen: ebenso.
    const expired = await newPair();
    const soon = (await relink(expired.a.token)).json.code;
    const seen = await findRelink(db, soon, NOW);
    expect(await claimRelink(db, seen!, soon, 'hash-expired', later(24))).toBe(false);
    expect((await sync(api, expired.b.token)).status).toBe(200);
  });

  it('der Code steht in keiner Antwort an die Geräte und öffnet nur sein eigenes Haus', async () => {
    const players = await newPair();
    const other = await newPair();
    const made = await relink(players.a.token);
    for (const token of [players.a.token, players.b.token, other.a.token, other.b.token]) {
      expect((await sync(api, token)).text).not.toContain(made.json.code);
    }
    const back = await claim(made.json.code);
    expect(back.json.view.houseId).toBe(players.a.view.houseId);
    // Das andere Haus ist unberührt.
    expect((await sync(api, other.b.token)).status).toBe(200);
    // Der Kopplungscode eines vollen Hauses öffnet weiterhin nichts.
    expect((await claim(players.code)).json.error).toBe('house_full');
  });
});
