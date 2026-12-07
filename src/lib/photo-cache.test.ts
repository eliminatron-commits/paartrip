// Fotos auf dem Gerät: laden aus dem Speicher, Fehlendes nachholen, Hauswechsel. Echter Speicher (fake-indexeddb),
// gestellt sind nur der Server und die Adressen der Bilder.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_JPEG } from '../../shared/autoplay.ts';
import type { PhotoResponse } from '../../shared/api.ts';
import type { HouseView } from '../../shared/model.ts';
import { ApiFailure } from './api.ts';
import { base64ToBytes } from './photo.ts';
import { jpegBlob, PhotoCache, type PhotoIdentity } from './photo-cache.ts';
import { openPhotoStore, type PhotoStore } from './photo-store.ts';

const ref = (id: string) => ({ id, width: 8, height: 6 });
const entry = (id: string) => ({ text: null, photo: ref(id), at: '2026-12-07T10:00:00.000Z' });

/** Eine Sicht, die genau diese Fotos nennt: je eines in der laufenden Aufgabe (eigenes, fremdes) und in einer erledigten. */
function viewWith(houseId: string, ids: { mine?: string; theirs?: string; done?: string[] }): HouseView {
  return {
    houseId,
    task: { progress: { type: 'share', contributors: ['a', 'b'], mine: ids.mine ? entry(ids.mine) : null, theirsSubmitted: Boolean(ids.theirs), theirs: ids.theirs ? entry(ids.theirs) : null } },
    done: (ids.done ?? []).map((id) => ({ progress: { type: 'share', entries: { a: entry(id) } } })),
    past: [],
  } as unknown as HouseView;
}

let store: PhotoStore;
let identity: PhotoIdentity | null;
let fetched: string[];
let serve: (id: string) => Promise<PhotoResponse>;
let revoked: string[];
let shown: Map<string, string | null>;
let made: number;

function makeCache() {
  return new PhotoCache({
    store,
    identity: () => identity,
    fetchPhoto: (_token, id) => {
      fetched.push(id);
      return serve(id);
    },
    makeUrl: () => `blob:photo-${++made}`,
    revokeUrl: (url) => revoked.push(url),
    onUrl: (id, url) => shown.set(id, url),
  });
}

beforeEach(async () => {
  store = await openPhotoStore('photos-cache-test', new IDBFactory());
  identity = { houseId: 'house-1', token: 'token-1' };
  fetched = [];
  serve = async (id) => ({ id, jpeg: TEST_JPEG });
  revoked = [];
  shown = new Map();
  made = 0;
});

describe('Fehlende Fotos nachholen', () => {
  it('holt nur, was lokal fehlt – und legt es im Speicher des aktuellen Hauses ab', async () => {
    await store.put('house-1', 'have', TEST_JPEG);
    const cache = makeCache();
    await cache.ensure(viewWith('house-1', { mine: 'have', theirs: 'new-1', done: ['new-2'] }));
    expect(fetched.sort()).toEqual(['new-1', 'new-2']);
    expect(await store.ids('house-1')).toEqual(new Set(['have', 'new-1', 'new-2']));
    expect(await store.ids('house-2')).toEqual(new Set());
    // Die Oberfläche erfährt von jedem neuen Bild.
    expect([...shown.keys()].sort()).toEqual(['new-1', 'new-2']);
    // Ein zweiter Durchgang mit derselben Sicht holt nichts mehr.
    fetched = [];
    await cache.ensure(viewWith('house-1', { mine: 'have', theirs: 'new-1', done: ['new-2'] }));
    expect(fetched).toEqual([]);
  });

  it('holt nacheinander und höchstens ein Lauf gleichzeitig; eine neuere Sicht folgt im Anschluss', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    serve = async (id) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return { id, jpeg: TEST_JPEG };
    };
    const cache = makeCache();
    const first = cache.ensure(viewWith('house-1', { mine: 'p1', theirs: 'p2' }));
    const second = cache.ensure(viewWith('house-1', { mine: 'p1', theirs: 'p2', done: ['p3'] }));
    await Promise.all([first, second]);
    expect(maxInFlight).toBe(1);
    expect(fetched.sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('ohne Netz endet der Lauf sofort; der nächste Abgleich versucht es wieder', async () => {
    serve = async () => {
      throw new ApiFailure('offline', 'No connection.');
    };
    const cache = makeCache();
    const view = viewWith('house-1', { mine: 'p1', theirs: 'p2', done: ['p3'] });
    await cache.ensure(view);
    expect(fetched).toHaveLength(1);
    expect(await store.ids('house-1')).toEqual(new Set());

    serve = async (id) => ({ id, jpeg: TEST_JPEG });
    fetched = [];
    await cache.ensure(viewWith('house-1', { mine: 'p1', theirs: 'p2', done: ['p3'] }));
    expect(fetched.sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('ein Foto, das der Server nicht liefert, hält die übrigen nicht auf', async () => {
    serve = async (id) => {
      if (id === 'gone') throw new ApiFailure('not_found', 'Not found.');
      return { id, jpeg: TEST_JPEG };
    };
    const cache = makeCache();
    await cache.ensure(viewWith('house-1', { mine: 'gone', theirs: 'fine' }));
    expect(await store.ids('house-1')).toEqual(new Set(['fine']));
  });

  it('eine Antwort, die kein JPEG ist, wird nicht abgelegt', async () => {
    serve = async (id) => ({ id, jpeg: 'iVBORw0KGgo=' });
    const cache = makeCache();
    await cache.ensure(viewWith('house-1', { mine: 'p1' }));
    expect(await store.ids('house-1')).toEqual(new Set());
    expect(shown.size).toBe(0);
  });

  it('eine Sicht aus einem anderen Haus als dem des Geräts löst nichts aus', async () => {
    const cache = makeCache();
    await cache.ensure(viewWith('house-2', { mine: 'p1' }));
    expect(fetched).toEqual([]);
    identity = null;
    await cache.ensure(viewWith('house-1', { mine: 'p1' }));
    expect(fetched).toEqual([]);
  });

  it('wechselt das Gerät mitten im Laden das Haus, wird nichts mehr geschrieben', async () => {
    serve = async (id) => {
      // Während das erste Foto unterwegs ist, gehört das Gerät schon zu einem anderen Haus.
      identity = { houseId: 'house-2', token: 'token-2' };
      return { id, jpeg: TEST_JPEG };
    };
    const cache = makeCache();
    await cache.ensure(viewWith('house-1', { mine: 'p1', theirs: 'p2' }));
    expect(fetched).toEqual(['p1']);
    expect(await store.ids('house-1')).toEqual(new Set());
    expect(await store.ids('house-2')).toEqual(new Set());
    expect(shown.size).toBe(0);
  });

  it('nach clear schreibt ein laufendes Nachladen nichts mehr, und die Sicht danach wird trotzdem abgearbeitet', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    serve = async (id) => {
      if (id === 'old') await gate;
      return { id, jpeg: TEST_JPEG };
    };
    const cache = makeCache();
    const running = cache.ensure(viewWith('house-1', { mine: 'old' }));
    await vi.waitFor(() => expect(fetched).toEqual(['old']));

    await cache.clear();
    const next = cache.ensure(viewWith('house-1', { mine: 'new' }));
    release();
    await Promise.all([running, next]);

    expect(await store.ids('house-1')).toEqual(new Set(['new']));
    expect(shown.get('old')).toBeUndefined();
  });
});

describe('Adressen für die Oberfläche', () => {
  it('url ist zuerst null, stößt das Laden aus dem Speicher an und liefert danach die Adresse', async () => {
    await store.put('house-1', 'p1', TEST_JPEG);
    const cache = makeCache();
    expect(cache.url('p1')).toBeNull();
    await vi.waitFor(() => expect(cache.url('p1')).toMatch(/^blob:photo-/));
    expect(shown.get('p1')).toBe(cache.url('p1'));
    // Eine zweite Anfrage macht keine zweite Adresse.
    expect(made).toBe(1);
  });

  it('ein Foto, das nicht vorliegt, bleibt null und wird nicht bei jedem Aufruf neu gesucht', async () => {
    const cache = makeCache();
    const get = vi.spyOn(store, 'get');
    expect(cache.url('nope')).toBeNull();
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(cache.url('nope')).toBeNull();
    expect(cache.url('nope')).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('ohne Gerät im Haus gibt es keine Adresse – und nach dem Einzug wird nachgesehen', async () => {
    await store.put('house-1', 'p1', TEST_JPEG);
    identity = null;
    const cache = makeCache();
    expect(cache.url('p1')).toBeNull();
    identity = { houseId: 'house-1', token: 'token-1' };
    expect(cache.url('p1')).toBeNull();
    await vi.waitFor(() => expect(cache.url('p1')).not.toBeNull());
  });

  it('ein Foto eines anderen Hauses ist nie zu sehen, auch nicht unter derselben id', async () => {
    await store.put('house-2', 'p1', TEST_JPEG);
    const cache = makeCache();
    cache.url('p1');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(cache.url('p1')).toBeNull();
  });
});

describe('Eigenes Foto sichern', () => {
  it('keep legt es ab und zeigt es, read liefert es zurück, forget löscht es und gibt die Adresse frei', async () => {
    const cache = makeCache();
    await cache.keep('mine', TEST_JPEG);
    expect(await store.get('house-1', 'mine')).toBe(TEST_JPEG);
    expect(await cache.read('mine')).toBe(TEST_JPEG);
    const url = cache.url('mine');
    expect(url).toMatch(/^blob:photo-/);

    await cache.forget('mine');
    expect(await cache.read('mine')).toBeNull();
    expect(revoked).toEqual([url]);
    expect(shown.get('mine')).toBeNull();
    expect(cache.url('mine')).toBeNull();
  });

  it('ersetzt keep ein Foto, wird die alte Adresse freigegeben', async () => {
    const cache = makeCache();
    await cache.keep('mine', TEST_JPEG);
    const first = cache.url('mine');
    await cache.keep('mine', TEST_JPEG);
    expect(revoked).toEqual([first]);
    expect(cache.url('mine')).not.toBe(first);
  });

  it('ein Foto vor dem Einzug ins Haus lässt sich nicht sichern', async () => {
    identity = null;
    await expect(makeCache().keep('mine', TEST_JPEG)).rejects.toThrow();
  });
});

describe('Rollenwechsel des Geräts', () => {
  it('clear leert den Speicher, gibt alle Adressen frei und meldet der Oberfläche, dass sie weg sind', async () => {
    const cache = makeCache();
    await cache.keep('p1', TEST_JPEG);
    await cache.keep('p2', TEST_JPEG);
    await store.put('house-2', 'other', TEST_JPEG);
    const urls = [cache.url('p1'), cache.url('p2')];

    await cache.clear();
    expect(revoked.sort()).toEqual(urls.sort());
    expect(shown.get('p1')).toBeNull();
    expect(shown.get('p2')).toBeNull();
    expect(await store.ids('house-1')).toEqual(new Set());
    expect(await store.ids('house-2')).toEqual(new Set());
    expect(cache.url('p1')).toBeNull();
  });
});

describe('jpegBlob', () => {
  it('ist ein Blob vom Typ image/jpeg mit genau den Bytes des base64-Texts', async () => {
    const blob = jpegBlob(TEST_JPEG);
    expect(blob.type).toBe('image/jpeg');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(base64ToBytes(TEST_JPEG));
  });
});
