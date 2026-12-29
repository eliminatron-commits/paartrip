// Lokale Kopie in IndexedDB: Geräte-Token, letzte Sicht vom Server, wartende Aktionen, Einstellungen.
// Jede Aktion wird hier gesichert, bevor irgendetwas anderes geschieht – iOS beendet Home-Bildschirm-Apps
// ohne Vorwarnung. Die Sicht kommt immer vom Server; das Gerät schreibt sie nie selbst um.
import type { Action } from '../../shared/actions.ts';
import type { CouponView, HouseView, PastChapterView, Slot } from '../../shared/model.ts';
import type { PuzzleKind } from '../../shared/puzzles/kinds.ts';
import type { FilmReport } from '../film/meter.ts';

/** Was dieses Gerät als Mitspieler ausweist. Das Token ist geheim. */
export interface DeviceRecord {
  token: string;
  houseId: string;
  slot: Slot;
}

/** Angefangenes zu einer Aufgabe: gelegte Teile, getippte Antworten. Die Form kennt nur, wer es abgelegt hat. */
export interface Draft {
  taskId: string;
  value: unknown;
}

/** Was dieses Gerät sich merkt, ohne dass der Server es kennt. */
export interface Settings {
  /** Der Nutzer hat Mitteilungen auf diesem Gerät eingeschaltet. */
  push: boolean;
  /** Klänge beim Platzieren, Lösen und Enthüllen. */
  sound: boolean;
  /** Leise Musik: tags das Tag-, abends das Abendlied, bei den Aufgaben "Everyday Pulse". */
  music: boolean;
  /** Rätselarten, deren Erklärung auf diesem Gerät schon gezeigt wurde. */
  introSeen: PuzzleKind[];
  /**
   * Zwischenstand der laufenden Aufgabe. Gelöst wird im Gespräch, also oft mit einem Wechsel in den Messenger –
   * und iOS beendet die App dabei ohne Vorwarnung. Was schon gelegt oder getippt ist, soll das überstehen.
   */
  draft: Draft | null;
  /** Postkarten der Reise, die dieses Gerät schon geöffnet hat (src/lib/trip.ts, postcardKey). */
  postcardsSeen: string[];
  /** Begegnungen im Hafen, die dieses Gerät schon gezeigt hat (src/lib/boat.ts, meetingKey). */
  meetingsSeen: string[];
  /** Kapitel, deren Auftakt dieses Gerät schon gezeigt hat (src/lib/opening.ts, openingKey). */
  openingsSeen: string[];
  /** Filme, deren Titelkarte dieses Gerät beantwortet hat ("Watch" oder "Later"): Sie kommen nicht mehr von selbst (src/film/due.ts, filmKey). */
  filmsShown: string[];
  /** Filme, die auf diesem Gerät zu Ende gesehen oder übersprungen wurden: Home bietet sie nicht mehr an. */
  filmsSeen: string[];
  /**
   * Filme, die gerade laufen: gesichert vor dem ersten Bild, gelöscht am Ende und bei jedem Verlassen der App. Steht beim
   * Start noch einer hier, hat iOS die App mitten im Film beendet – dann bietet sie zuerst die ruhige Fassung an.
   */
  filmTries: string[];
  /** Wie flüssig der letzte Film auf diesem Gerät lief; bleibt hier und geht an niemanden. */
  filmReport: FilmReport | null;
}

export const DEFAULT_SETTINGS: Settings = { push: false, sound: true, music: true, introSeen: [], draft: null, postcardsSeen: [], meetingsSeen: [], openingsSeen: [], filmsShown: [], filmsSeen: [], filmTries: [], filmReport: null };

/** Die Sicht, wie eine frühere Version der App sie gespeichert hat: ohne Kapitelliste, Gutscheine ohne Kapitel. */
export type CachedView = Omit<HouseView, 'past' | 'coupons'> & {
  past?: PastChapterView[];
  coupons: (Omit<CouponView, 'chapter'> & { chapter?: number })[];
};

/**
 * Bringt eine gespeicherte Sicht auf die heutige Form: Bisher gab es nur das eine laufende Kapitel, also keine
 * abgeschlossenen, und jeder Gutschein gehört zu ihm. Eine Sicht, die schon passt, bleibt wie sie ist.
 */
export function upgradeCachedView(view: CachedView): HouseView {
  return {
    ...view,
    past: view.past ?? [],
    coupons: view.coupons.map((coupon) => ({ ...coupon, chapter: coupon.chapter ?? view.chapter })),
  };
}

export interface Stored {
  device: DeviceRecord | null;
  view: HouseView | null;
  /** Wartende Aktionen in der Reihenfolge, in der sie entstanden sind. */
  queue: Action[];
  settings: Settings;
}

export interface LocalStore {
  load(): Promise<Stored>;
  /** Nach Anlegen oder Beitreten: Gerät und erste Sicht sichern. */
  enter(device: DeviceRecord, view: HouseView): Promise<void>;
  enqueue(action: Action): Promise<void>;
  /** Ergebnis eines Abgleichs in einem Schritt: neue Sicht sichern, erledigte Aktionen aus der Warteschlange nehmen. */
  commitSync(view: HouseView | null, settledIds: string[]): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  /** Ersetzt alles (Import eines Gerätestands). */
  replaceAll(stored: Stored): Promise<void>;
}

const KV = 'kv';
const QUEUE = 'queue';

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB-Fehler'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB-Transaktion abgebrochen'));
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB-Fehler'));
  });
}

function open(name: string, factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(name, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(KV);
    // Fortlaufender Schlüssel = Reihenfolge der Warteschlange.
    request.result.createObjectStore(QUEUE, { autoIncrement: true });
  };
  return result(request);
}

export async function openStore(name = 'paartrip', factory: IDBFactory = indexedDB): Promise<LocalStore> {
  const db = await open(name, factory);

  return {
    async load() {
      const tx = db.transaction([KV, QUEUE], 'readonly');
      const kv = tx.objectStore(KV);
      const [device, view, settings, queue] = await Promise.all([
        result(kv.get('device') as IDBRequest<DeviceRecord | undefined>),
        result(kv.get('view') as IDBRequest<HouseView | undefined>),
        result(kv.get('settings') as IDBRequest<Partial<Settings> | undefined>),
        result(tx.objectStore(QUEUE).getAll() as IDBRequest<Action[]>),
      ]);
      return { device: device ?? null, view: view ? upgradeCachedView(view as CachedView) : null, queue, settings: { ...DEFAULT_SETTINGS, ...settings } };
    },

    async enter(device, view) {
      const tx = db.transaction(KV, 'readwrite');
      tx.objectStore(KV).put(device, 'device');
      tx.objectStore(KV).put(view, 'view');
      await done(tx);
    },

    async enqueue(action) {
      const tx = db.transaction(QUEUE, 'readwrite');
      tx.objectStore(QUEUE).add(action);
      await done(tx);
    },

    async commitSync(view, settledIds) {
      const settled = new Set(settledIds);
      const tx = db.transaction([KV, QUEUE], 'readwrite');
      if (view) tx.objectStore(KV).put(view, 'view');
      const cursorRequest = tx.objectStore(QUEUE).openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (settled.has((cursor.value as Action).id)) cursor.delete();
        cursor.continue();
      };
      await done(tx);
    },

    async saveSettings(settings) {
      const tx = db.transaction(KV, 'readwrite');
      tx.objectStore(KV).put(settings, 'settings');
      await done(tx);
    },

    async replaceAll(stored) {
      const tx = db.transaction([KV, QUEUE], 'readwrite');
      const kv = tx.objectStore(KV);
      const queue = tx.objectStore(QUEUE);
      kv.clear();
      queue.clear();
      if (stored.device) kv.put(stored.device, 'device');
      if (stored.view) kv.put(stored.view, 'view');
      kv.put(stored.settings, 'settings');
      for (const action of stored.queue) queue.add(action);
      await done(tx);
    },
  };
}
