// Notizen und Fotos (Phase 9) mit zwei Geräten über die Oberfläche – gegen den Build mit Testkapitel (Projekt
// "webkit-chapters"). Im ersten Testkapitel (hinter den echten Kapiteln) folgen auf die fünf Frageformate eine Foto-Aufgabe für beide (t2-photo-sky)
// und eine Notiz nur von a (t2-note-wish); scripts/test-chapter.ts.
import { expect, type Page, test } from '@playwright/test';
import type { ShareTask } from '../shared/content-schema.ts';
import { LIMITS } from '../shared/limits.ts';
import { PHOTO_MAX_SIDE } from '../shared/share.ts';
import { TEST_PREFIX } from '../scripts/test-chapter.ts';
import { closePhones, houseChapter, openTab, openTabPastMilestone, openTask, refresh, returnToApp } from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

const { house } = testChapters();
const share = (id: string): ShareTask => {
  const found = house.tasks.find((t): t is ShareTask => t.type === 'share' && t.id === id);
  if (!found) throw new Error(`Testkapitel ohne ${id}`);
  return found;
};
const PHOTO = share(`${TEST_PREFIX}photo-sky`);
const NOTE = share(`${TEST_PREFIX}note-wish`);

/** So groß ist das "Kamerafoto" im Test – größer als PHOTO_MAX_SIDE, im Seitenverhältnis 3:2. */
const SHOT = { width: 3000, height: 2000 };
const shrunk = { width: PHOTO_MAX_SIDE, height: Math.round((PHOTO_MAX_SIDE * SHOT.height) / SHOT.width) };

/**
 * Ein großes JPEG, wie es eine Kamera liefert: im Test-Browser auf ein Canvas gezeichnet (Rauschen, damit es sich
 * nicht beliebig klein packen lässt) und als Datei-Inhalt zurückgegeben.
 */
async function cameraShot(page: Page, seed: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ({ width, height, seed }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d')!;
      const image = g.createImageData(width, height);
      let x = seed;
      for (let i = 0; i < image.data.length; i += 4) {
        x = (x * 1103515245 + 12345) & 0x7fffffff;
        image.data[i] = (i / 4) % width / (width / 255);
        image.data[i + 1] = x & 0xff;
        image.data[i + 2] = Math.floor(i / 4 / width) / (height / 255);
        image.data[i + 3] = 255;
      }
      g.putImageData(image, 0, 0);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.95));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    },
    { ...SHOT, seed },
  );
  return Buffer.from(base64, 'base64');
}

async function choosePhoto(page: Page, seed: number): Promise<void> {
  const buffer = await cameraShot(page, seed);
  expect(buffer.length, 'das Testfoto ist größer als die Grenze').toBeGreaterThan(LIMITS.photoBytes);
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'shot.jpg', mimeType: 'image/jpeg', buffer });
}

/** Breite, Höhe und Byte-Größe eines angezeigten Fotos. */
async function shown(page: Page, scope: string): Promise<{ width: number; height: number; bytes: number }[]> {
  const images = page.locator(`${scope} [data-testid="photo"] img`);
  await expect(images.first()).toBeVisible();
  return images.evaluateAll((list) =>
    Promise.all(
      (list as HTMLImageElement[]).map(async (img) => {
        await img.decode();
        const bytes = (await (await fetch(img.src)).blob()).size;
        return { width: img.naturalWidth, height: img.naturalHeight, bytes };
      }),
    ),
  );
}

test('Foto für beide: verkleinert, nach Neustart noch da, verborgen bis beide abgeschickt haben, offline nachgereicht', async ({ browser }) => {
  test.setTimeout(timeLimit(180_000));
  const { a, b } = await houseChapter(browser);
  await openTask([a, b], PHOTO.id);

  // a wählt ein großes Foto und schreibt eine Zeile dazu.
  const card = (page: Page) => page.locator(`[data-testid="task"][data-task="${PHOTO.id}"]`);
  await expect(card(a.page)).toHaveAttribute('data-kind', 'photo');
  await expect(card(a.page)).toContainText(PHOTO.prompt);
  await choosePhoto(a.page, 1);
  for (const photo of await shown(a.page, '[data-testid="task"]')) {
    expect(photo).toMatchObject(shrunk);
    expect(photo.bytes).toBeLessThanOrEqual(LIMITS.photoBytes);
  }
  await a.page.getByTestId('share-text').locator('input').fill('Clouds over the river');
  await a.page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await checkScreen(a.page, 'share-photo-input');

  // Beendet iOS die App, sind Foto und Zeile beim nächsten Öffnen noch da.
  await a.page.reload();
  await openTabPastMilestone(a.page, 'Today');
  await expect(card(a.page).locator('[data-testid="photo"] img')).toBeVisible();
  await expect(a.page.getByTestId('share-text').locator('input')).toHaveValue('Clouds over the river');
  await a.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(a.page.getByTestId('task-waiting')).toBeVisible();
  await expect(a.page.getByTestId('share-mine')).toContainText('Clouds over the river');
  await checkScreen(a.page, 'share-photo-waiting');

  // b weiß nur, dass a abgeschickt hat – kein Foto, keine Zeile.
  await refresh(b.page);
  await expect(b.page.getByTestId('partner-in')).toBeVisible();
  await expect(b.page.locator('[data-testid="photo"]')).toHaveCount(0);
  await expect(b.page.getByText('Clouds over the river')).toHaveCount(0);

  // b schickt ohne Netz ab: Es bleibt auf dem Gerät und geht mit, sobald das Netz zurück ist.
  await choosePhoto(b.page, 2);
  await b.context.setOffline(true);
  await b.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(b.page.getByTestId('task-sent')).toBeVisible();
  await b.context.setOffline(false);
  await refresh(b.page);
  await openTabPastMilestone(b.page, 'Today');
  const sharedOn = (page: Page) => page.locator(`[data-testid="shared"][data-task="${PHOTO.id}"]`);
  await expect(sharedOn(b.page).locator('[data-testid="shared-entry"]')).toHaveCount(2);
  await expect(sharedOn(b.page)).toContainText('Clouds over the river');
  for (const photo of await shown(b.page, '[data-testid="shared"]')) expect(photo).toMatchObject(shrunk);

  await refresh(a.page);
  await openTabPastMilestone(a.page, 'Today');
  await expect(sharedOn(a.page).locator('[data-testid="photo"] img')).toHaveCount(2);
  await sharedOn(a.page).scrollIntoViewIfNeeded();
  await checkScreen(a.page, 'share-photo-shared');

  // Ohne Netz neu gestartet: Beide Fotos kommen aus dem Speicher des Geräts.
  await a.page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await a.context.setOffline(true);
  await a.page.reload();
  await openTabPastMilestone(a.page, 'Today');
  await expect(sharedOn(a.page).locator('[data-testid="photo"] img')).toHaveCount(2);
  for (const photo of await shown(a.page, '[data-testid="shared"]')) expect(photo).toMatchObject(shrunk);
});

test('Notiz nur von a: b sieht den Hinweis, dann die Notiz, sobald a abgeschickt hat', async ({ browser }) => {
  const { a, b } = await houseChapter(browser);
  await openTask([a, b], NOTE.id);

  await expect(b.page.getByTestId('task-for-partner')).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  await expect(a.page.locator(`[data-testid="task"][data-task="${NOTE.id}"]`)).toHaveAttribute('data-kind', 'note');
  const note = 'A picnic by the lake, with too many snacks.';
  const field = a.page.getByTestId('share-text').locator('textarea');
  await expect(field).toHaveAttribute('maxlength', String(LIMITS.noteLength));
  await field.fill(note);
  await checkScreen(a.page, 'share-note-input');
  await a.page.getByRole('button', { name: 'Send', exact: true }).click();

  for (const page of [a.page, b.page]) {
    await returnToApp(page);
    await refresh(page);
    await openTab(page, 'Today');
    await expect(page.locator(`[data-testid="shared"][data-task="${NOTE.id}"]`)).toContainText(note);
  }
  await checkScreen(b.page, 'share-note-shared');
});

/** Wie viele Fotos der Fotospeicher des Geräts hält (IndexedDB "paartrip-photos", src/lib/photo-store.ts). */
const storedPhotos = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('paartrip-photos');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('photos')) return resolve(0);
          const count = db.transaction('photos').objectStore('photos').count();
          count.onsuccess = () => {
            db.close();
            resolve(count.result);
          };
          count.onerror = () => reject(count.error);
        };
      }),
  );

test('lehnt der Server eine Abgabe ab, ist die Eingabe samt Foto wieder da; "Start over" leert den Fotospeicher', async ({ browser, request }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await houseChapter(browser);
  await openTask([a, b], PHOTO.id);
  await choosePhoto(a.page, 3);
  await a.page.getByTestId('share-text').locator('input').fill('Rain on the window');

  // Unterwegs wird die Abgabe verfälscht (Breite 0), wie es ein kaputtes Gerät täte: Der echte Worker lehnt sie ab.
  // Verfälscht wird im fetch der Seite – page.route sieht Anfragen nicht, die über den Service Worker laufen.
  const api = test.info().project.metadata.api as string;
  await a.page.evaluate(() => {
    const original = window.fetch.bind(window);
    (window as unknown as { restoreFetch: () => void }).restoreFetch = () => (window.fetch = original);
    window.fetch = (input, init) => {
      if (String(input).endsWith('/sync') && typeof init?.body === 'string') {
        const body = JSON.parse(init.body) as { actions?: { type: string; photo?: { width: number } | null }[] };
        for (const action of body.actions ?? []) if (action.type === 'share.submit' && action.photo) action.photo.width = 0;
        return original(input, { ...init, body: JSON.stringify(body) });
      }
      return original(input, init);
    };
  });
  await a.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(a.page.getByTestId('rejected-note')).toBeVisible();
  const card = a.page.locator(`[data-testid="task"][data-task="${PHOTO.id}"]`);
  await expect(card.getByTestId('task-sent')).toHaveCount(0);
  await expect(card.locator('[data-testid="photo"] img')).toBeVisible();
  await expect(a.page.getByTestId('share-text').locator('input')).toHaveValue('Rain on the window');

  // Ohne Verfälschung geht dieselbe Eingabe durch.
  await a.page.evaluate(() => (window as unknown as { restoreFetch: () => void }).restoreFetch());
  await a.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(a.page.getByTestId('share-mine')).toContainText('Rain on the window');
  expect(await storedPhotos(a.page)).toBeGreaterThan(0);

  // Vergisst der Server das Haus, führt "Start over" zurück zum Anfang – und kein Foto bleibt auf dem Gerät.
  const forgotten = await request.post(`${api}/__test/forget-house?code=${a.code}`);
  expect(forgotten.status()).toBe(204);
  await returnToApp(a.page);
  await a.page.getByRole('button', { name: 'Start over' }).click();
  await a.page.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(a.page.getByRole('heading', { name: 'Welcome home' })).toBeVisible();
  await expect.poll(() => storedPhotos(a.page)).toBe(0);
});
