// Fotos des aktuellen Hauses auf dem Gerät: aus IndexedDB zeigen, fehlende vom Server nachholen.
// Ohne Svelte und ohne Browser-Objekte geschrieben (alles Äußere kommt über `PhotoCacheDeps`), damit Vitest es prüft;
// photos.svelte.ts macht daraus den reaktiven Baustein für die Oberfläche.
//
// Jedes Foto gehört zu einem Haus (Schlüssel im Speicher). Wechselt das Gerät seine Rolle, wird alles geleert
// (`clear`); was dann noch unterwegs ist, schreibt nichts mehr – dafür zählt `generation` hoch.
import type { PhotoResponse } from '../../shared/api.ts';
import type { HouseView } from '../../shared/model.ts';
import { looksLikeJpeg, visiblePhotoIds } from '../../shared/share.ts';
import { ApiFailure } from './api.ts';
import { base64ToBytes } from './photo.ts';
import type { PhotoStore } from './photo-store.ts';

/** Wer dieses Gerät gerade ist: Haus und Token. `null`, solange es zu keinem Haus gehört. */
export interface PhotoIdentity {
  houseId: string;
  token: string;
}

export interface PhotoCacheDeps {
  store: PhotoStore;
  identity(): PhotoIdentity | null;
  fetchPhoto(token: string, id: string): Promise<PhotoResponse>;
  /** Eine Adresse für das Bild (im Browser: Object-URL), und sie wieder freigeben. */
  makeUrl(jpeg: string): string;
  revokeUrl(url: string): void;
  /** Meldet der Oberfläche, dass ein Bild jetzt (nicht mehr) vorliegt. */
  onUrl(id: string, url: string | null): void;
}

/** Das Bild als Blob für `URL.createObjectURL` – keine data:-URLs, sie liegen sonst doppelt im Speicher. */
export function jpegBlob(jpeg: string): Blob {
  return new Blob([base64ToBytes(jpeg)], { type: 'image/jpeg' });
}

export class PhotoCache {
  private deps: PhotoCacheDeps;
  private urls = new Map<string, string>();
  private loading = new Set<string>();
  /** Aus dem Speicher gelesen und nicht gefunden – bis ein Foto dazukommt, muss niemand noch einmal nachsehen. */
  private missing = new Set<string>();
  private generation = 0;
  private running: Promise<void> | null = null;
  private latest: HouseView | null = null;

  constructor(deps: PhotoCacheDeps) {
    this.deps = deps;
  }

  /** Die Adresse eines Fotos, sobald es lokal vorliegt. Der erste Aufruf stößt das Laden aus dem Speicher an. */
  url(id: string): string | null {
    const url = this.urls.get(id);
    if (url) return url;
    if (!this.loading.has(id) && !this.missing.has(id)) void this.load(id);
    return null;
  }

  private async load(id: string): Promise<void> {
    const identity = this.deps.identity();
    if (!identity) return;
    const generation = this.generation;
    this.loading.add(id);
    try {
      const jpeg = await this.deps.store.get(identity.houseId, id);
      if (generation !== this.generation) return;
      if (jpeg === null) this.missing.add(id);
      else this.show(id, jpeg);
    } catch (error) {
      console.error(error);
    } finally {
      if (generation === this.generation) this.loading.delete(id);
    }
  }

  private show(id: string, jpeg: string): void {
    const previous = this.urls.get(id);
    const url = this.deps.makeUrl(jpeg);
    this.urls.set(id, url);
    this.missing.delete(id);
    this.deps.onUrl(id, url);
    if (previous) this.deps.revokeUrl(previous);
  }

  /** Eigenes, noch nicht abgeschicktes Foto sichern. */
  async keep(id: string, jpeg: string): Promise<void> {
    const identity = this.deps.identity();
    if (!identity) throw new Error('Gerät ist nicht gekoppelt');
    const generation = this.generation;
    await this.deps.store.put(identity.houseId, id, jpeg);
    if (generation === this.generation) this.show(id, jpeg);
  }

  async read(id: string): Promise<string | null> {
    const identity = this.deps.identity();
    return identity ? this.deps.store.get(identity.houseId, id) : null;
  }

  /** Ein ersetztes Entwurfsfoto löschen. */
  async forget(id: string): Promise<void> {
    const identity = this.deps.identity();
    if (!identity) return;
    const url = this.urls.get(id);
    this.urls.delete(id);
    this.missing.add(id);
    this.deps.onUrl(id, null);
    if (url) this.deps.revokeUrl(url);
    await this.deps.store.delete(identity.houseId, id);
  }

  /** Alles leeren (Rolle des Geräts wechselt) und Adressen freigeben; was noch unterwegs ist, schreibt nichts mehr. */
  async clear(): Promise<void> {
    this.generation += 1;
    for (const [id, url] of this.urls) {
      this.deps.onUrl(id, null);
      this.deps.revokeUrl(url);
    }
    this.urls.clear();
    this.loading.clear();
    this.missing.clear();
    this.latest = null;
    await this.deps.store.clear();
  }

  /**
   * Holt die Fotos, die die Sicht nennt und die noch fehlen, nacheinander. Höchstens ein Lauf gleichzeitig: Kommt
   * während des Laufs eine neuere Sicht, wird sie im Anschluss abgearbeitet. Ohne Netz endet der Lauf sofort,
   * jeder andere Fehler eines Fotos bleibt still – der nächste Abgleich versucht es wieder.
   */
  ensure(view: HouseView): Promise<void> {
    this.latest = view;
    this.running ??= this.loop().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async loop(): Promise<void> {
    let handled: HouseView | null = null;
    while (this.latest && this.latest !== handled) {
      handled = this.latest;
      try {
        if (await this.pass(handled)) return;
      } catch (error) {
        console.error(error);
        return;
      }
    }
  }

  /** Ein Durchgang für eine Sicht. Liefert true, wenn das Netz fehlt. */
  private async pass(view: HouseView): Promise<boolean> {
    const generation = this.generation;
    const identity = this.deps.identity();
    if (!identity || identity.houseId !== view.houseId) return false;
    const have = await this.deps.store.ids(identity.houseId);
    for (const id of visiblePhotoIds(view)) {
      if (have.has(id)) continue;
      if (generation !== this.generation) return false;
      let response: PhotoResponse;
      try {
        response = await this.deps.fetchPhoto(identity.token, id);
      } catch (error) {
        if (error instanceof ApiFailure && error.code === 'offline') return true;
        // Nicht gefunden, abgewiesen, Serverfehler: dieses Foto bleibt aus, die übrigen kommen trotzdem.
        continue;
      }
      if (!response || typeof response.jpeg !== 'string' || !looksLikeJpeg(response.jpeg)) continue;
      // Das Gerät darf inzwischen nicht die Rolle gewechselt haben: Ein Foto des alten Hauses gehört nicht in den Speicher.
      if (generation !== this.generation || this.deps.identity()?.houseId !== identity.houseId) return false;
      await this.deps.store.put(identity.houseId, id, response.jpeg);
      if (generation !== this.generation) return false;
      have.add(id);
      this.show(id, response.jpeg);
    }
    return false;
  }
}
