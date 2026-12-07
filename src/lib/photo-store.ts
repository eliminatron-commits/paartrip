// Fotos auf dem Gerät, in einer eigenen IndexedDB: Die Datenbank "paartrip" (store.ts) bleibt unberührt, damit
// eine ältere App-Version, die sie noch offen hält, nie auf ein Upgrade warten muss.
// Der Schlüssel enthält die Haus-id – nach einem Wechsel des Hauses erscheint nie ein fremdes Foto.
// Ein Foto ist das JPEG als base64-Text, so wie der Server es liefert und annimmt.

export interface PhotoStore {
  get(houseId: string, id: string): Promise<string | null>;
  put(houseId: string, id: string, jpeg: string): Promise<void>;
  delete(houseId: string, id: string): Promise<void>;
  /** Alle ids der Fotos dieses Hauses. */
  ids(houseId: string): Promise<Set<string>>;
  /** Alles, aller Häuser. */
  clear(): Promise<void>;
}

const PHOTOS = 'photos';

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
    request.result.createObjectStore(PHOTOS);
  };
  return result(request);
}

export async function openPhotoStore(name = 'paartrip-photos', factory: IDBFactory = indexedDB): Promise<PhotoStore> {
  const db = await open(name, factory);

  return {
    async get(houseId, id) {
      const tx = db.transaction(PHOTOS, 'readonly');
      const jpeg = await result(tx.objectStore(PHOTOS).get([houseId, id]) as IDBRequest<string | undefined>);
      return jpeg ?? null;
    },

    async put(houseId, id, jpeg) {
      const tx = db.transaction(PHOTOS, 'readwrite');
      tx.objectStore(PHOTOS).put(jpeg, [houseId, id]);
      await done(tx);
    },

    async delete(houseId, id) {
      const tx = db.transaction(PHOTOS, 'readwrite');
      tx.objectStore(PHOTOS).delete([houseId, id]);
      await done(tx);
    },

    async ids(houseId) {
      const tx = db.transaction(PHOTOS, 'readonly');
      const keys = await result(tx.objectStore(PHOTOS).getAllKeys() as unknown as IDBRequest<[string, string][]>);
      return new Set(keys.filter((key) => key[0] === houseId).map((key) => key[1]));
    },

    async clear() {
      const tx = db.transaction(PHOTOS, 'readwrite');
      tx.objectStore(PHOTOS).clear();
      await done(tx);
    },
  };
}
