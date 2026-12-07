// Der Abgleich auf dem Gerät, geprüft mit echter IndexedDB-Logik (fake-indexeddb) und einem kleinen
// Server, der dieselben Regeln aus shared/ anwendet wie der Worker.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import generated from '../../generated/content-rules.json';
import type { SyncRequest, SyncResponse } from '../../shared/api.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import { type PhotoUpload } from '../../shared/actions.ts';
import { TEST_JPEG } from '../../shared/autoplay.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { HouseState, Slot } from '../../shared/model.ts';
import { applyAction, createHouse, joinHouse } from '../../shared/rules.ts';
import { PHOTO_TIMEOUT_MS } from '../../shared/share.ts';
import { deriveView } from '../../shared/view.ts';
import { syncSchema } from '../../shared/wire.ts';
import { ApiFailure, type Transport } from './api.ts';
import { DeviceFileError } from './device-file.ts';
import { type LocalStore, openStore } from './store.ts';
import { type Snapshot, SyncEngine } from './sync-engine.ts';

const content = generated as unknown as RulesContent;
const NOW = '2026-11-11T10:00:00.000Z';
const CODE = 'ABCD2345';

/** Server im Kleinen: ein Haus, dieselben Regeln, dazu Schalter für Netzausfall und verlorene Antworten. */
class FakeServer {
  state: HouseState | null = null;
  tokens = new Map<string, Slot>();
  seen = new Set<string>();
  online = true;
  /** Die nächste Abgleich-Anfrage wird angewendet, aber ihre Antwort kommt nicht an. */
  loseNextResponse = false;
  /** Wird aufgerufen, während eine Abgleich-Anfrage unterwegs ist. */
  duringSync: (() => void) | null = null;
  syncRequests: SyncRequest[] = [];
  /** Zeitgrenze, mit der jede Abgleich-Anfrage kam (undefined: die übliche). Parallel zu `syncRequests`. */
  syncTimeouts: (number | undefined)[] = [];
  /** Abgleiche mit Foto (also mit der langen Zeitgrenze) laufen in die Zeitgrenze, ohne dass der Server sie anwendet. */
  failPhotoUploads = false;

  private view(slot: Slot) {
    return deriveView(this.state!, slot, { content, now: NOW, pairingCode: CODE });
  }

  private enter(slot: Slot) {
    const token = `token-${slot}-${'x'.repeat(24)}`;
    this.tokens.set(token, slot);
    return { token, view: this.view(slot) };
  }

  transport(): Pick<Transport, 'createHouse' | 'joinHouse' | 'sync'> {
    const reach = () => {
      if (!this.online) throw new ApiFailure('offline', 'No connection.');
    };
    return {
      createHouse: async ({ name }) => {
        reach();
        this.state = createHouse('house-1', name, { content, now: NOW });
        return this.enter('a');
      },
      joinHouse: async ({ code, name }) => {
        reach();
        if (!this.state || code !== CODE) throw new ApiFailure('invalid_code', 'No house with this code.');
        const next = joinHouse(this.state, name, { content, now: NOW });
        if (!next) throw new ApiFailure('house_full', 'This house already has two people.');
        this.state = next;
        return this.enter('b');
      },
      sync: async (token, body, options): Promise<SyncResponse> => {
        reach();
        if (this.failPhotoUploads && body.actions.some((a) => a.type === 'share.submit' && a.photo)) throw new ApiFailure('offline', 'No connection.');
        const slot = this.tokens.get(token);
        if (!slot || !this.state) throw new ApiFailure('unauthorized', 'This device is not linked to a house.');
        // Wie der Worker: Was nicht dem Schema entspricht, wird als Ganzes abgewiesen.
        if (!syncSchema.safeParse(body).success) throw new ApiFailure('bad_request', 'Request does not match the expected shape.');
        this.syncRequests.push(structuredClone(body));
        this.syncTimeouts.push(options?.timeoutMs);
        const results = body.actions.map((action) => {
          if (this.seen.has(action.id)) return { id: action.id, outcome: 'duplicate' as const };
          this.seen.add(action.id);
          const applied = applyAction(this.state!, slot, action, { content, now: NOW });
          this.state = applied.state;
          return applied.result;
        });
        this.duringSync?.();
        if (this.loseNextResponse) {
          this.loseNextResponse = false;
          throw new ApiFailure('offline', 'No connection.');
        }
        return { view: this.view(slot), results };
      },
    };
  }

  secretTexts(): string[] {
    return (this.state?.coupons ?? []).flatMap((c) => (c.kind === 'secret' ? [c.text] : []));
  }
}

let server: FakeServer;
let idb: IDBFactory;
let ids = 0;

beforeEach(() => {
  server = new FakeServer();
  idb = new IDBFactory();
  ids = 0;
});

/**
 * Ein Gerät: eigener Speicher (Name der Datenbank), eigener Abgleich. Derselbe Name = dasselbe Gerät nach Neustart.
 * `wrap` hängt sich in den Speicher, um Abläufe mitten im Schreiben nachzustellen.
 */
async function device(name: string, wrap: (store: LocalStore) => LocalStore = (store) => store, onSwitched?: () => Promise<void> | void) {
  const snapshots: Snapshot[] = [];
  const store = wrap(await openStore(name, idb));
  const engine = new SyncEngine(store, server.transport(), (s) => snapshots.push(s), {
    now: () => new Date(NOW),
    id: () => `action-${name}-${String(++ids).padStart(4, '0')}`,
  }, onSwitched);
  await engine.load();
  return { engine, store, snapshots, get last() { return snapshots.at(-1)!; } };
}

async function pairedDevices() {
  const a = await device('phone-a');
  await a.engine.createHouse('Ada');
  const b = await device('phone-b');
  await b.engine.joinHouse(CODE, 'Bao');
  await a.engine.sync();
  return { a, b };
}

describe('Koppeln und lokale Kopie', () => {
  it('ein frisches Gerät ist ungekoppelt und fragt den Server nicht', async () => {
    const a = await device('phone-a');
    await a.engine.sync();
    expect(a.last).toMatchObject({ status: 'unpaired', view: null, pending: 0 });
    expect(server.syncRequests).toHaveLength(0);
  });

  it('nach dem Anlegen ist das Gerät gekoppelt, und der Stand übersteht einen Neustart ohne Netz', async () => {
    const a = await device('phone-a');
    await a.engine.createHouse('Ada');
    expect(a.last).toMatchObject({ status: 'paired', view: { you: 'a', pairingCode: CODE } });

    server.online = false;
    const restarted = await device('phone-a');
    expect(restarted.last).toMatchObject({ status: 'paired', view: { you: 'a', players: { a: { name: 'Ada' } } } });
    await restarted.engine.sync();
    expect(restarted.last).toMatchObject({ status: 'paired', offline: true, view: { you: 'a' } });
  });

  it('ein abgelehnter Beitritt lässt das Gerät ungekoppelt', async () => {
    const { a } = await pairedDevices();
    expect(a.last.view?.players.b?.name).toBe('Bao');
    const c = await device('phone-c');
    await expect(c.engine.joinHouse(CODE, 'Cleo')).rejects.toMatchObject({ code: 'house_full' });
    await expect(c.engine.joinHouse('WRONG234', 'Cleo')).rejects.toMatchObject({ code: 'invalid_code' });
    expect(c.last.status).toBe('unpaired');
    expect((await c.store.load()).device).toBeNull();
  });
});

describe('Aktionen und Warteschlange', () => {
  it('eine Aktion von A erscheint bei B nach dessen Abgleich – die Sicht kommt immer vom Server', async () => {
    const { a, b } = await pairedDevices();
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'A walk at sunrise' });
    expect(a.last.pending).toBe(0);
    expect(a.last.view?.coupons.some((c) => c.text === 'A walk at sunrise')).toBe(true);

    // B weiß davon erst nach dem eigenen Abgleich – und erfährt den Text nicht.
    expect(b.last.view?.coupons.filter((c) => c.kind === 'secret')).toHaveLength(0);
    await b.engine.sync();
    expect(b.last.view?.coupons.filter((c) => c.kind === 'secret')).toEqual([expect.objectContaining({ from: 'a', state: 'veiled', text: null })]);
  });

  it('offline bleibt die Aktion gesichert in der Warteschlange und wird später nachgereicht – auch nach einem Neustart', async () => {
    const { a } = await pairedDevices();
    const viewBefore = a.last.view;
    server.online = false;
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'Made offline' });

    expect(a.last).toMatchObject({ pending: 1, offline: true });
    // Die Oberfläche erfährt, was wartet – damit sie es nicht noch einmal anbietet.
    expect(a.last.queued).toMatchObject([{ type: 'coupon.deposit', text: 'Made offline' }]);
    // Kein vorauseilendes Umschreiben: Die Sicht bleibt, wie der Server sie zuletzt geschickt hat.
    expect(a.last.view).toEqual(viewBefore);
    expect((await a.store.load()).queue.map((x) => x.type)).toEqual(['coupon.deposit']);
    expect(server.secretTexts()).toEqual([]);

    // Die App wird beendet und später mit Netz wieder geöffnet.
    server.online = true;
    const restarted = await device('phone-a');
    expect(restarted.last.pending).toBe(1);
    expect(restarted.last.queued).toMatchObject([{ type: 'coupon.deposit', text: 'Made offline' }]);
    await restarted.engine.sync();
    expect(restarted.last).toMatchObject({ pending: 0, queued: [], offline: false });
    expect(server.secretTexts()).toEqual(['Made offline']);
    expect((await restarted.store.load()).queue).toEqual([]);
  });

  it('geht die Antwort verloren, wird dieselbe Aktion erneut gesendet und nur einmal angewendet', async () => {
    const { a } = await pairedDevices();
    server.loseNextResponse = true;
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'Only once' });
    expect(a.last).toMatchObject({ pending: 1, offline: true });
    expect(server.secretTexts()).toEqual(['Only once']);

    await a.engine.sync();
    expect(a.last).toMatchObject({ pending: 0, offline: false });
    expect(server.secretTexts()).toEqual(['Only once']);
    const sentIds = server.syncRequests.flatMap((r) => r.actions.map((x) => x.id));
    expect(sentIds).toHaveLength(2);
    expect(new Set(sentIds).size).toBe(1);
  });

  it('eine abgelehnte Aktion verlässt die Warteschlange und wird gemeldet', async () => {
    const a = await device('phone-a');
    await a.engine.createHouse('Ada');
    // Allein im Haus lehnt der Server jede Aktion ab.
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'Too early' });
    expect(a.last).toMatchObject({ pending: 0, rejected: 1 });
    expect((await a.store.load()).queue).toEqual([]);
    a.engine.dismissRejected();
    expect(a.last.rejected).toBe(0);
  });

  it('eine lange Warteschlange geht in Teilen und in der ursprünglichen Reihenfolge raus', async () => {
    const { a } = await pairedDevices();
    const count = LIMITS.actionsPerSync + 10;
    server.online = false;
    for (let i = 0; i < count; i++) await a.engine.dispatch({ type: 'coupon.deposit', text: `gift ${i}` });
    expect(a.last.pending).toBe(count);

    server.online = true;
    server.syncRequests = [];
    await a.engine.sync();
    expect(a.last.pending).toBe(0);
    expect(server.syncRequests.every((r) => r.actions.length <= LIMITS.actionsPerSync)).toBe(true);
    expect(server.secretTexts()).toEqual(Array.from({ length: count }, (_, i) => `gift ${i}`));
  });

  it('eine Aktion, die der Server als fehlerhaft abweist, hält die anderen nicht auf', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'first' });
    // Länger, als der Server annimmt – etwa nach einem Update mit strengeren Regeln.
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'x'.repeat(LIMITS.couponTextLength + 1) });
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'third' });

    server.online = true;
    await a.engine.sync();
    expect(a.last).toMatchObject({ pending: 0, rejected: 1, error: null });
    expect(server.secretTexts()).toEqual(['first', 'third']);
    expect((await a.store.load()).queue).toEqual([]);
  });

  it('eine Aktion, die während eines laufenden Abgleichs entsteht, geht direkt im Anschluss raus', async () => {
    const { a } = await pairedDevices();
    let second: Promise<void> | null = null;
    server.duringSync = () => {
      server.duringSync = null;
      second = a.engine.dispatch({ type: 'coupon.deposit', text: 'second' });
    };
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'first' });
    await second;
    expect(a.last).toMatchObject({ pending: 0, syncing: false });
    expect(server.secretTexts()).toEqual(['first', 'second']);
  });

  it('kennt der Server das Gerät nicht mehr, wird das gemeldet und nichts verworfen', async () => {
    const { a } = await pairedDevices();
    server.tokens.clear();
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'kept' });
    expect(a.last).toMatchObject({ status: 'paired', error: 'unauthorized', pending: 1, offline: false });
    expect((await a.store.load()).queue).toHaveLength(1);
  });
});

describe('Export und Import des Gerätestands', () => {
  it('ein leeres Gerät übernimmt Rolle, Stand und wartende Aktionen', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'travels along' });
    const file = JSON.stringify(await a.engine.exportDevice());
    expect(file).toContain(a.engine.token);

    // Neues Telefon, leerer Speicher.
    server.online = true;
    const fresh = await device('new-phone');
    expect(fresh.last.status).toBe('unpaired');
    await fresh.engine.importDevice(file);

    expect(fresh.last).toMatchObject({ status: 'paired', pending: 0, view: { you: 'a', houseId: 'house-1', players: { a: { name: 'Ada' }, b: { name: 'Bao' } } } });
    expect(fresh.engine.token).toBe(a.engine.token);
    expect(server.secretTexts()).toEqual(['travels along']);

    // … und bleibt es nach einem Neustart.
    const restarted = await device('new-phone');
    expect(restarted.last).toMatchObject({ status: 'paired', view: { you: 'a' } });
  });

  it('ein Abgleich, der mitten im Import beginnt, läuft nicht mehr unter der bisherigen Rolle', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'from the backup' });
    const file = JSON.stringify(await a.engine.exportDevice());
    server.online = true;

    // Auf Baos Telefon wird Adas Sicherung eingespielt. Während der Speicher ersetzt wird, kehrt die App
    // in den Vordergrund zurück und stößt einen Abgleich an.
    let interrupt: (() => void) | null = null;
    const phone = await device('phone-b', (store) => ({
      ...store,
      replaceAll: async (stored) => {
        interrupt?.();
        await store.replaceAll(stored);
      },
    }));
    expect(phone.last.view?.you).toBe('b');
    let interrupted = false;
    interrupt = () => {
      interrupted = true;
      void phone.engine.sync();
    };
    await phone.engine.importDevice(file);

    expect(interrupted).toBe(true);
    expect(phone.last).toMatchObject({ status: 'paired', pending: 0, syncing: false, view: { you: 'a' } });
    // Die wartende Aktion aus der Sicherung kam unter Adas Rolle an – nicht unter Baos.
    expect(server.state?.coupons.filter((c) => c.kind === 'secret')).toEqual([expect.objectContaining({ from: 'a', text: 'from the backup' })]);
    expect(await phone.store.load()).toMatchObject({ device: { slot: 'a' }, view: { you: 'a' }, queue: [] });
  });

  it('eine fremde oder beschädigte Datei wird abgelehnt und ändert nichts', async () => {
    const { a, b } = await pairedDevices();
    const good = await b.engine.exportDevice();
    const bad = [
      'not json',
      '{}',
      JSON.stringify({ ...good, format: 'something-else' }),
      JSON.stringify({ ...good, device: { ...good.device, token: '' } }),
      JSON.stringify({ ...good, view: { ...good.view, you: 'a' } }),
      JSON.stringify({ ...good, queue: 'not a list' }),
    ];
    for (const text of bad) await expect(a.engine.importDevice(text), text.slice(0, 40)).rejects.toBeInstanceOf(DeviceFileError);
    expect(a.last).toMatchObject({ status: 'paired', view: { you: 'a' } });
    expect((await a.store.load()).device?.slot).toBe('a');
  });

  it('eine wartende Aktion, die nicht mehr gültig ist, macht die Sicherung nicht unbrauchbar', async () => {
    const { a } = await pairedDevices();
    const good = await a.engine.exportDevice();
    // Etwa nach einem Update: Eine alte wartende Aktion passt nicht mehr zum Schema, eine andere schon.
    const stillFine = { type: 'coupon.deposit', text: 'still fine', id: 'action-kept-0001', at: NOW };
    const file = JSON.stringify({ ...good, queue: [{ type: 'house.burn' }, stillFine] });

    const fresh = await device('new-phone');
    await fresh.engine.importDevice(file);
    // Der Platz im Haus ist übernommen, die gültige Aktion nachgereicht, die ungültige gemeldet.
    expect(fresh.last).toMatchObject({ status: 'paired', pending: 0, rejected: 1, view: { you: 'a', houseId: 'house-1' } });
    expect(fresh.engine.token).toBe(a.engine.token);
    expect(server.secretTexts()).toEqual(['still fine']);
  });

  it('ohne Haus gibt es nichts zu exportieren', async () => {
    const a = await device('phone-a');
    await expect(a.engine.exportDevice()).rejects.toBeInstanceOf(DeviceFileError);
  });
});

describe('Neuanfang', () => {
  it('kennt der Server das Gerät nicht mehr, lässt sich die Kopplung lösen und ein neues Haus beginnen', async () => {
    const { a } = await pairedDevices();
    server.tokens.clear();
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'never arrives' });
    expect(a.last).toMatchObject({ status: 'paired', error: 'unauthorized', pending: 1 });

    await a.engine.reset();
    expect(a.last).toMatchObject({ status: 'unpaired', view: null, pending: 0, error: null, offline: false });
    expect(a.engine.token).toBeNull();
    expect(await a.store.load()).toMatchObject({ device: null, view: null, queue: [] });

    // Auch nach einem Neustart ist das Gerät frei – und kann von vorn beginnen.
    const restarted = await device('phone-a');
    expect(restarted.last).toMatchObject({ status: 'unpaired', pending: 0 });
    await restarted.engine.createHouse('Ada');
    expect(restarted.last).toMatchObject({ status: 'paired', view: { you: 'a', players: { b: null } } });
  });

  it('ein Abgleich, der noch läuft, schreibt nach dem Neuanfang nichts zurück', async () => {
    const { a } = await pairedDevices();
    let reset: Promise<void> | null = null;
    server.duringSync = () => {
      server.duringSync = null;
      reset = a.engine.reset();
    };
    await a.engine.dispatch({ type: 'coupon.deposit', text: 'last one' });
    await reset;
    expect(a.last).toMatchObject({ status: 'unpaired', view: null, pending: 0, syncing: false });
    expect(await a.store.load()).toMatchObject({ device: null, view: null, queue: [] });
  });
});

describe('Einstellungen des Geräts', () => {
  it('zwei Änderungen kurz nacheinander gehen beide ein – auch nach einem Neustart', async () => {
    const phone = await device('phone-a');
    // Die Erklärung ist gelesen, und gleich danach wird der erste Zug im Rätsel gesichert.
    await Promise.all([
      phone.engine.updateSettings({ introSeen: ['sequence'] }),
      phone.engine.updateSettings({ draft: { taskId: 'some-task', value: [2, 0, 1] } }),
      phone.engine.updateSettings({ sound: false }),
    ]);
    const expected = { introSeen: ['sequence'], draft: { taskId: 'some-task', value: [2, 0, 1] }, sound: false };
    expect(phone.last.settings).toMatchObject(expected);
    expect((await device('phone-a')).last.settings).toMatchObject(expected);
  });
});

describe('Foto in der Warteschlange', () => {
  const photo = (id: string, patch: Partial<PhotoUpload> = {}): PhotoUpload => ({ id, width: 8, height: 6, jpeg: TEST_JPEG, ...patch });
  const submitPhoto = (id: string, patch: Partial<PhotoUpload> = {}) => ({ type: 'share.submit' as const, taskId: 'some-task', text: null, photo: photo(id, patch) });
  const deposit = (text: string) => ({ type: 'coupon.deposit' as const, text });
  /** Was in einer Anfrage steckt: Typ und, bei Fotos, die id. */
  const shape = (request: SyncRequest) => request.actions.map((a) => (a.type === 'share.submit' ? `photo:${a.photo?.id}` : a.type));

  it('eine Aktion mit Foto reist allein mit der langen Zeitgrenze; was davor wartet, geht vorher in eigenen Teilen, was danach, im Anschluss', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch(deposit('one'));
    await a.engine.dispatch(deposit('two'));
    await a.engine.dispatch(submitPhoto('photo-0001'));
    await a.engine.dispatch(deposit('three'));
    await a.engine.dispatch(submitPhoto('photo-0002'));

    server.online = true;
    server.syncRequests = [];
    server.syncTimeouts = [];
    await a.engine.sync();
    expect(server.syncRequests.map(shape)).toEqual([['coupon.deposit', 'coupon.deposit'], ['photo:photo-0001'], ['coupon.deposit'], ['photo:photo-0002']]);
    expect(server.syncTimeouts).toEqual([undefined, PHOTO_TIMEOUT_MS, undefined, PHOTO_TIMEOUT_MS]);
    expect(a.last).toMatchObject({ pending: 0, offline: false, error: null });
    expect(server.secretTexts()).toEqual(['one', 'two', 'three']);
  });

  it('ein Foto an erster Stelle geht sofort allein raus', async () => {
    const { a } = await pairedDevices();
    server.syncRequests = [];
    server.syncTimeouts = [];
    await a.engine.dispatch(submitPhoto('photo-0001'));
    expect(server.syncRequests.map(shape)).toEqual([['photo:photo-0001']]);
    expect(server.syncTimeouts).toEqual([PHOTO_TIMEOUT_MS]);
  });

  it('Aktionen ohne Foto gehen weiter mit der üblichen Zeitgrenze', async () => {
    const { a } = await pairedDevices();
    server.syncTimeouts = [];
    await a.engine.dispatch(deposit('plain'));
    expect(server.syncTimeouts).toEqual([undefined]);
  });

  it('ein Foto, das den Server nicht erreicht, hält die Sicht nicht auf: ein leerer Abgleich holt sie trotzdem', async () => {
    const { a, b } = await pairedDevices();
    await b.engine.dispatch(deposit('from Bao'));
    expect(a.last.view?.coupons.filter((c) => c.kind === 'secret')).toHaveLength(0);

    server.failPhotoUploads = true;
    server.syncRequests = [];
    await a.engine.dispatch(submitPhoto('photo-0001'));
    // Das Foto wartet weiter, das Gerät gilt als offline – aber die Sicht ist frisch (Bao hat etwas hinterlegt).
    expect(a.last).toMatchObject({ pending: 1, offline: true });
    expect(a.last.view?.coupons.filter((c) => c.kind === 'secret')).toEqual([expect.objectContaining({ from: 'b', state: 'veiled' })]);
    expect(server.syncRequests.map(shape)).toEqual([[]]);
    expect(server.syncTimeouts.at(-1)).toBeUndefined();
    // Die Sicht ist auch gesichert, nicht nur im Speicher.
    expect((await a.store.load()).view?.coupons.filter((c) => c.kind === 'secret')).toHaveLength(1);
    expect((await a.store.load()).queue.map((x) => x.type)).toEqual(['share.submit']);

    server.failPhotoUploads = false;
    await a.engine.sync();
    expect(a.last).toMatchObject({ pending: 0, offline: false });
  });

  it('scheitert das Foto, bleibt die Reihenfolge: spätere Aktionen warten hinter ihm und gehen danach in dieser Reihenfolge raus', async () => {
    const { a } = await pairedDevices();
    server.failPhotoUploads = true;
    await a.engine.dispatch(deposit('before'));
    await a.engine.dispatch(submitPhoto('photo-0001'));
    await a.engine.dispatch(deposit('after'));
    expect(a.last.queued.map((x) => x.type)).toEqual(['share.submit', 'coupon.deposit']);
    // Nichts hinter dem Foto wurde vorgezogen.
    expect(server.secretTexts()).toEqual(['before']);

    server.failPhotoUploads = false;
    server.syncRequests = [];
    await a.engine.sync();
    expect(server.syncRequests.map(shape)).toEqual([['photo:photo-0001'], ['coupon.deposit']]);
    expect(server.secretTexts()).toEqual(['before', 'after']);
    expect(a.last.pending).toBe(0);
  });

  it('ist das Foto angekommen und nur die Antwort verloren, geht es nicht doppelt ein', async () => {
    const { a } = await pairedDevices();
    server.loseNextResponse = true;
    await a.engine.dispatch(submitPhoto('photo-0001'));
    expect(a.last).toMatchObject({ pending: 1, offline: true });

    await a.engine.sync();
    expect(a.last).toMatchObject({ pending: 0, offline: false });
    // Dieselbe Aktion (gleiche id) wurde zweimal gesendet und nur einmal angewendet.
    const photoIds = server.syncRequests.filter((r) => r.actions.length > 0).map((r) => r.actions[0]!.id);
    expect(photoIds).toHaveLength(2);
    expect(new Set(photoIds).size).toBe(1);
  });

  it('ein Foto, das der Server als fehlerhaft abweist, wird verworfen wie jede andere Aktion – die übrigen kommen durch', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch(deposit('first'));
    await a.engine.dispatch(submitPhoto('photo-bad-1', { width: 0 }));
    await a.engine.dispatch(deposit('last'));

    server.online = true;
    await a.engine.sync();
    expect(a.last).toMatchObject({ pending: 0, rejected: 1, error: null, offline: false });
    expect(server.secretTexts()).toEqual(['first', 'last']);
    expect((await a.store.load()).queue).toEqual([]);
  });

  it('die Sicht der Oberfläche enthält nur Verweis und Maße, die Warteschlange im Speicher das ganze Bild', async () => {
    const { a } = await pairedDevices();
    server.online = false;
    await a.engine.dispatch(submitPhoto('photo-0001'));
    await a.engine.dispatch(deposit('note'));

    const [queuedPhoto] = a.last.queued;
    expect(queuedPhoto).toMatchObject({ type: 'share.submit', taskId: 'some-task', photo: { id: 'photo-0001', width: 8, height: 6, jpeg: '' } });
    expect(JSON.stringify(a.last.queued)).not.toContain(TEST_JPEG.slice(0, 60));
    for (const snapshot of a.snapshots) expect(JSON.stringify(snapshot.queued)).not.toContain(TEST_JPEG.slice(0, 60));

    // Gesichert ist das ganze Bild: im Speicher, nach einem Neustart und in der Sicherungsdatei.
    const stored = (await a.store.load()).queue[0];
    expect(stored).toMatchObject({ type: 'share.submit', photo: { jpeg: TEST_JPEG } });
    const restarted = await device('phone-a');
    expect(restarted.last.queued[0]).toMatchObject({ photo: { id: 'photo-0001', jpeg: '' } });
    expect((await restarted.engine.exportDevice()).queue[0]).toMatchObject({ photo: { jpeg: TEST_JPEG } });

    // Und abgeschickt wird das ganze Bild.
    server.online = true;
    server.syncRequests = [];
    await restarted.engine.sync();
    expect(server.syncRequests[0]?.actions[0]).toMatchObject({ type: 'share.submit', photo: { jpeg: TEST_JPEG } });
  });
});

describe('Rollenwechsel meldet sich', () => {
  it('Import und Neuanfang rufen den Rückruf auf – bevor die neue Sicht gemeldet wird', async () => {
    const { a } = await pairedDevices();
    const file = JSON.stringify(await a.engine.exportDevice());
    const calls: string[] = [];
    let phoneRef: Awaited<ReturnType<typeof device>> | null = null;
    const phone = await device('phone-new', undefined, () => {
      // Zu diesem Zeitpunkt hat die Oberfläche die neue Sicht noch nicht gesehen.
      calls.push(`switched (view of ${phoneRef?.last.view?.houseId ?? 'none'})`);
    });
    phoneRef = phone;

    await phone.engine.importDevice(file);
    expect(calls).toEqual(['switched (view of none)']);
    expect(phone.last.view?.houseId).toBe('house-1');
    expect(phone.engine.houseId).toBe('house-1');

    await phone.engine.reset();
    expect(calls).toHaveLength(2);
    expect(phone.engine.houseId).toBeNull();
  });

  it('der Rückruf läuft nicht, wenn die Datei abgelehnt wird', async () => {
    let calls = 0;
    const phone = await device('phone-new', undefined, () => {
      calls += 1;
    });
    await expect(phone.engine.importDevice('not json')).rejects.toBeInstanceOf(DeviceFileError);
    expect(calls).toBe(0);
  });
});
