// Fotos für die Oberfläche (Phase 9): reaktive Adressen der Bilder des aktuellen Hauses. Die Logik steht in
// photo-cache.ts; hier kommen Svelte-Zustand, Object-URLs und die Verbindung zur Sitzung dazu.
// Die Sitzung (session.svelte.ts) ruft `linkPhotos` auf und meldet jede neue Sicht – so entsteht kein Kreis aus Importen.
import type { PhotoResponse } from '../../shared/api.ts';
import type { HouseView } from '../../shared/model.ts';
import { jpegBlob, PhotoCache, type PhotoIdentity } from './photo-cache.ts';
import { openPhotoStore, type PhotoStore } from './photo-store.ts';

/** Eine id für ein neues Foto, auf dem Gerät erzeugt beim Auswählen. */
export function newPhotoId(): string {
  return crypto.randomUUID();
}

/** Aus der Sitzung: wer dieses Gerät ist und wie ein Foto geholt wird. */
export interface PhotoLink {
  identity(): PhotoIdentity | null;
  fetchPhoto(token: string, id: string): Promise<PhotoResponse>;
}

let link: PhotoLink | null = null;

/** Eine eigene Datenbank, erst beim ersten Gebrauch geöffnet. */
let opened: Promise<PhotoStore> | null = null;
const open = (): Promise<PhotoStore> => (opened ??= openPhotoStore());
const store: PhotoStore = {
  get: async (houseId, id) => (await open()).get(houseId, id),
  put: async (houseId, id, jpeg) => (await open()).put(houseId, id, jpeg),
  delete: async (houseId, id) => (await open()).delete(houseId, id),
  ids: async (houseId) => (await open()).ids(houseId),
  clear: async () => (await open()).clear(),
};

/** Reaktiv: id → Object-URL. Geändert wird nur in asynchronen Rückrufen, nie während eine Oberfläche rechnet. */
const urls = $state<Record<string, string | undefined>>({});

const cache = new PhotoCache({
  store,
  identity: () => link?.identity() ?? null,
  fetchPhoto: (token, id) => {
    if (!link) throw new Error('Fotos sind noch nicht mit der Sitzung verbunden');
    return link.fetchPhoto(token, id);
  },
  makeUrl: (jpeg) => URL.createObjectURL(jpegBlob(jpeg)),
  revokeUrl: (url) => URL.revokeObjectURL(url),
  onUrl: (id, url) => {
    if (url) urls[id] = url;
    else delete urls[id];
  },
});

/** Einmal bitten, dass iOS den Speicher nicht von selbst räumt; ein Nein oder ein Fehler ändert nichts. */
let persistAsked = false;
function askPersist(): void {
  if (persistAsked) return;
  persistAsked = true;
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {
    // Nicht verfügbar: dann eben nicht.
  }
}

export const photos = {
  /** Object-URL eines Fotos des aktuellen Hauses, sobald es lokal vorliegt; sonst null. */
  url(id: string): string | null {
    const url = urls[id] ?? null;
    if (url) return url;
    cache.url(id);
    return null;
  },
  /** Eigenes, noch nicht abgeschicktes Foto sichern. */
  keep(id: string, jpeg: string): Promise<void> {
    askPersist();
    return cache.keep(id, jpeg);
  },
  /** Das Foto als base64 aus dem Speicher – fürs Abschicken. */
  read: (id: string): Promise<string | null> => cache.read(id),
  /** Ein ersetztes Entwurfsfoto löschen. */
  forget: (id: string): Promise<void> => cache.forget(id),
};

/**
 * Von der Sitzung: verbindet die Fotos mit dem Gerät. Liefert, was die Sitzung melden muss –
 * `viewChanged` nach jedem Abgleich mit neuer Sicht, `deviceSwitched` wenn das Gerät seine Rolle wechselt.
 */
export function linkPhotos(deps: PhotoLink): { viewChanged(view: HouseView): void; deviceSwitched(): Promise<void> } {
  link = deps;
  return {
    viewChanged(view) {
      askPersist();
      void cache.ensure(view);
    },
    async deviceSwitched() {
      try {
        await cache.clear();
      } catch (error) {
        console.error(error);
      }
    },
  };
}
