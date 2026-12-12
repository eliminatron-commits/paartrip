// Fotos, wie eine Kamera sie liefert: im Test-Browser auf ein Canvas gezeichnet, als JPEG zurückgegeben. Hochformat,
// Querformat und quadratisch, alle größer als `PHOTO_MAX_SIDE` – die App muss sie verkleinern.
import { expect, type Page } from '@playwright/test';
import { LIMITS } from '../../shared/limits.ts';
import { PHOTO_MAX_SIDE } from '../../shared/share.ts';

export type Shape = 'landscape' | 'portrait' | 'square';

const SHOT: Record<Shape, { width: number; height: number }> = {
  landscape: { width: 3000, height: 2000 },
  portrait: { width: 2000, height: 3000 },
  square: { width: 2400, height: 2400 },
};

/** So groß soll das Foto sein, nachdem die App es verkleinert hat (längste Seite `PHOTO_MAX_SIDE`, Seitenverhältnis bleibt). */
export function shrunkSize(shape: Shape): { width: number; height: number } {
  const { width, height } = SHOT[shape];
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Ein JPEG dieser Form; `seed` bestimmt Farben und Bildaufbau. */
export async function cameraShot(page: Page, seed: number, shape: Shape): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ({ seed, ...size }) => {
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const g = canvas.getContext('2d')!;
      let state = seed >>> 0;
      const next = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const hue = Math.floor(next() * 360);
      const sky = g.createLinearGradient(0, 0, 0, size.height);
      sky.addColorStop(0, `hsl(${hue} 55% 38%)`);
      sky.addColorStop(0.6, `hsl(${(hue + 40) % 360} 70% 72%)`);
      sky.addColorStop(1, `hsl(${(hue + 80) % 360} 45% 30%)`);
      g.fillStyle = sky;
      g.fillRect(0, 0, size.width, size.height);
      // Etwas Inhalt, damit die Datei nicht auf wenige Kilobyte schrumpft.
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `hsla(${Math.floor(next() * 360)} 60% ${30 + Math.floor(next() * 50)}% / ${0.15 + next() * 0.5})`;
        g.beginPath();
        g.arc(next() * size.width, next() * size.height, 10 + next() * 160, 0, Math.PI * 2);
        g.fill();
      }
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.92));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    },
    { seed, ...SHOT[shape] },
  );
  return Buffer.from(base64, 'base64');
}

/** Wählt das Foto im Feld "Photo" der Aufgabe. */
export async function choosePhoto(page: Page, seed: number, shape: Shape): Promise<void> {
  const buffer = await cameraShot(page, seed, shape);
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'shot.jpg', mimeType: 'image/jpeg', buffer });
}

/**
 * Prüft jedes Foto unter `scope`: verkleinert auf die erwartete Größe (±1 px Rundung), in der Form des Originals und
 * nicht größer als erlaubt.
 */
export async function expectShrunkPhotos(page: Page, scope: string, shapes: Shape[]): Promise<void> {
  const images = page.locator(`${scope} [data-testid="photo"] img`);
  await expect(images).toHaveCount(shapes.length);
  const found = await images.evaluateAll((list) =>
    Promise.all(
      (list as HTMLImageElement[]).map(async (img) => {
        await img.decode();
        const bytes = (await (await fetch(img.src)).blob()).size;
        return { width: img.naturalWidth, height: img.naturalHeight, bytes };
      }),
    ),
  );
  // Die Reihenfolge im DOM ist die der Beiträge; ein Beitrag ohne Foto fehlt – deshalb zählen nur Form und Größe je Foto.
  const wanted = shapes.map(shrunkSize);
  for (const photo of found) {
    expect(photo.bytes, 'Foto größer als erlaubt').toBeLessThanOrEqual(LIMITS.photoBytes);
    expect(
      wanted.some((size) => Math.abs(size.width - photo.width) <= 1 && Math.abs(size.height - photo.height) <= 1),
      `Foto ${photo.width}×${photo.height} passt zu keiner erwarteten Größe (${wanted.map((s) => `${s.width}×${s.height}`).join(', ')})`,
    ).toBe(true);
  }
}
