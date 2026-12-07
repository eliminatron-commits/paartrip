// Der Fotospeicher auf dem Gerät (eigene Datenbank, Schlüssel je Haus).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openPhotoStore, type PhotoStore } from './photo-store.ts';
import { openStore } from './store.ts';

let factory: IDBFactory;
let photos: PhotoStore;

beforeEach(async () => {
  factory = new IDBFactory();
  photos = await openPhotoStore('photos-test', factory);
});

describe('Fotospeicher', () => {
  it('ein abgelegtes Foto lässt sich wieder lesen; ein unbekanntes ist null', async () => {
    expect(await photos.get('house-1', 'p1')).toBeNull();
    await photos.put('house-1', 'p1', '/9j/AAAA');
    expect(await photos.get('house-1', 'p1')).toBe('/9j/AAAA');
    expect(await photos.get('house-1', 'p2')).toBeNull();
  });

  it('Ablegen unter derselben id ersetzt das Foto', async () => {
    await photos.put('house-1', 'p1', '/9j/AAAA');
    await photos.put('house-1', 'p1', '/9j/BBBB');
    expect(await photos.get('house-1', 'p1')).toBe('/9j/BBBB');
    expect(await photos.ids('house-1')).toEqual(new Set(['p1']));
  });

  it('ein Haus sieht nie die Fotos eines anderen – auch nicht unter derselben id', async () => {
    await photos.put('house-1', 'p1', '/9j/one');
    await photos.put('house-2', 'p1', '/9j/two');
    await photos.put('house-2', 'p2', '/9j/three');
    expect(await photos.get('house-1', 'p1')).toBe('/9j/one');
    expect(await photos.get('house-2', 'p1')).toBe('/9j/two');
    expect(await photos.ids('house-1')).toEqual(new Set(['p1']));
    expect(await photos.ids('house-2')).toEqual(new Set(['p1', 'p2']));
    expect(await photos.ids('house-3')).toEqual(new Set());
  });

  it('Haus-ids, die ineinander enden oder einen Trenner enthalten, bleiben getrennt', async () => {
    await photos.put('a', 'b/c', '/9j/x');
    await photos.put('a/b', 'c', '/9j/y');
    expect(await photos.get('a', 'b/c')).toBe('/9j/x');
    expect(await photos.get('a/b', 'c')).toBe('/9j/y');
    expect(await photos.ids('a')).toEqual(new Set(['b/c']));
  });

  it('Löschen entfernt genau ein Foto', async () => {
    await photos.put('house-1', 'p1', '/9j/one');
    await photos.put('house-1', 'p2', '/9j/two');
    await photos.delete('house-1', 'p1');
    expect(await photos.ids('house-1')).toEqual(new Set(['p2']));
    // Ein Foto, das es nicht gibt, zu löschen ist kein Fehler.
    await expect(photos.delete('house-1', 'nope')).resolves.toBeUndefined();
  });

  it('clear leert alle Häuser', async () => {
    await photos.put('house-1', 'p1', '/9j/one');
    await photos.put('house-2', 'p2', '/9j/two');
    await photos.clear();
    expect(await photos.ids('house-1')).toEqual(new Set());
    expect(await photos.ids('house-2')).toEqual(new Set());
  });

  it('die Fotos überstehen das Schließen und erneute Öffnen', async () => {
    await photos.put('house-1', 'p1', '/9j/one');
    const again = await openPhotoStore('photos-test', factory);
    expect(await again.get('house-1', 'p1')).toBe('/9j/one');
  });

  it('die Datenbank des Spielstands bleibt unberührt: eigener Name, eigene Version', async () => {
    const main = await openStore('paartrip', factory);
    await photos.put('house-1', 'p1', '/9j/one');
    expect((await main.load()).device).toBeNull();
    const names = (await factory.databases()).map((db) => db.name).sort();
    expect(names).toEqual(['paartrip', 'photos-test']);
  });
});
