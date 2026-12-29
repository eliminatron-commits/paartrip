// Ein live gerechneter Film (src/film/) im echten Browser: Er zeigt Bilder, wartet auf die Geste – und führt bei jedem Ausfall
// zurück in die App. Läuft gegen den Build mit Testkapitel; nur der hat die Griffe
// `window.playFilm` und `window.film` (vite.config.ts, __TEST_HOOKS__). Noch zeigt kein Kapitel einen Film; die Tests öffnen ihn selbst.
// Bilder werden nie mit gespeicherten verglichen: Windows und Linux rechnen sie verschieden.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { closePhones, openSettings, type Phone, phone, type PhoneOptions, SAFE_AREA, SAFE_AREA_LANDSCAPE } from './phones.ts';
import { checkScreen, inSafeAreas, smallTargets } from './screen-checks.ts';
import { timeLimit } from './time-limit.ts';

interface FilmHandle {
  seconds: number;
  shots(): { id: string; start: number; end: number }[];
  gl(): WebGL2RenderingContext | null;
  time(): number;
  seek(time: number): void;
  runFrom(time: number): void;
  loseContext(back: boolean): void;
}
type FilmWindow = { film: FilmHandle; playFilm(id: string): void };

// Jeder Test hat sein eigenes Gerät; nichts davon baut aufeinander auf.
test.describe.configure({ mode: 'parallel' });
test.afterEach(closePhones);

const scene = (page: Page) => page.getByTestId('film');
const text = (page: Page) => page.getByTestId('film-text');
const button = (page: Page, name: string) => scene(page).getByRole('button', { name, exact: true });
const openFilm = (page: Page) => page.evaluate(() => (window as unknown as FilmWindow).playFilm('casting-off'));
const stage = (page: Page, name: string) => expect(scene(page)).toHaveAttribute('data-stage', name, { timeout: timeLimit(20_000) });

async function openCard(browser: Browser, options: PhoneOptions = {}, prepare?: (page: Page) => Promise<unknown>): Promise<Phone> {
  const solo = await phone(browser, options);
  if (prepare) {
    await prepare(solo.page);
    await solo.page.reload();
  }
  await openSettings(solo.page);
  await openFilm(solo.page);
  await stage(solo.page, 'card');
  return solo;
}

async function start(browser: Browser, options: PhoneOptions = {}): Promise<Phone> {
  const solo = await openCard(browser, options);
  await button(solo.page, 'Watch').click();
  await stage(solo.page, 'film');
  return solo;
}

const seek = (page: Page, time: number) => page.evaluate((t) => (window as unknown as FilmWindow).film.seek(t), time);
const runFrom = (page: Page, time: number) => page.evaluate((t) => (window as unknown as FilmWindow).film.runFrom(t), time);

/** Die App ist wieder da und bedienbar: die Einstellungen, aus denen der Film kam, und die Navigation. */
async function backInApp(page: Page): Promise<void> {
  await expect(scene(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByTestId('update-result')).not.toBeEmpty();
}

interface SavedFilm {
  filmTries?: string[];
  filmReport?: { fps: number; breaks: number; lost: number; finished: boolean } | null;
}

/** Was auf dem Gerät gesichert ist (IndexedDB), nicht nur der Zustand der Seite. */
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<SavedFilm>((resolve, reject) => {
        const open = indexedDB.open('paartrip');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('kv').objectStore('kv').get('settings');
          get.onsuccess = () => {
            resolve((get.result as SavedFilm | undefined) ?? {});
            open.result.close();
          };
        };
      }),
  );
const savedTries = async (page: Page) => (await saved(page)).filmTries ?? [];
const savedReport = async (page: Page) => (await saved(page)).filmReport ?? null;

/** Prüfsumme und Streuung des Bilds zur Zeit t, dazu der Fehlerstand der Grafik. */
function measure(page: Page, times: number[]) {
  return page.evaluate((list) => {
    const { film } = window as unknown as FilmWindow;
    return list.map((time) => {
      film.seek(time);
      const gl = film.gl()!;
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      const data = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let hash = 0;
      let sum = 0;
      let squares = 0;
      const tones = new Set<number>();
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
        hash = (Math.imul(hash, 31) + (r << 16) + (g << 8) + b) | 0;
        const light = (r + g + b) / 3;
        sum += light;
        squares += light * light;
        tones.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      }
      const count = data.length / 4;
      return { time, hash, spread: Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2)), tones: tones.size, error: gl.getError() };
    });
  }, times);
}

/**
 * Kontrast der Schrift zu dem, was hinter ihr zu sehen ist (Mittel je Zeile); der schlechteste zählt. Gemessen wird am fertigen
 * Bild mit durchsichtiger Schrift ohne ihren Schatten – der hilft beim Lesen, zählt hier aber nicht mit.
 */
async function textContrast(page: Page): Promise<number> {
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="film-text"] span')].flatMap((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return [...range.getClientRects()].map(({ x, y, width, height }) => ({ x, y, width, height, color: getComputedStyle(line).color.match(/[\d.]+/g)!.map(Number) }));
    }),
  );
  const hidden = await page.addStyleTag({ content: '[data-testid="film-text"]{color:transparent!important;text-shadow:none!important}' });
  const picture = (await page.screenshot()).toString('base64');
  await hidden.evaluate((element) => (element as unknown as HTMLElement).remove());
  return page.evaluate(
    async ({ picture, lines }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const scale = image.width / innerWidth;
      const linear = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      const light = (r: number, g: number, b: number) => 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
      const ratios = lines.map(({ x, y, width, height, color }) => {
        const { data } = pen.getImageData(x * scale, y * scale, width * scale, height * scale);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += light(data[i]!, data[i + 1]!, data[i + 2]!);
        return (light(color[0]!, color[1]!, color[2]!) + 0.05) / (sum / (data.length / 4) + 0.05);
      });
      return Number(Math.min(...ratios).toFixed(2));
    },
    { picture, lines },
  );
}

test('jede Einstellung zeigt ein Bild, das nur von der Zeit abhängt', async ({ browser }) => {
  const { page } = await start(browser);
  const shots = await page.evaluate(() => (window as unknown as FilmWindow).film.shots());
  expect(shots.length).toBeGreaterThan(3);
  const times = shots.flatMap(({ start: from, end }) => [0.2, 0.55, 0.9].map((part) => from + (end - from) * part));
  const forward = await measure(page, times);
  for (const picture of forward) {
    expect(picture.error, `Grafikfehler bei ${picture.time}`).toBe(0);
    expect(picture.spread, `einfarbig bei ${picture.time}`).toBeGreaterThan(6);
    expect(picture.tones, `leer bei ${picture.time}`).toBeGreaterThan(20);
  }
  // Verschiedene Zeiten, verschiedene Bilder – und rückwärts angesprungen genau dieselben.
  expect(new Set(forward.map(({ hash }) => hash)).size).toBe(times.length);
  const back = await measure(page, [...times].reverse());
  expect(back.reverse().map(({ hash }) => hash)).toEqual(forward.map(({ hash }) => hash));
});

test('Sichtprüfung: Texte und Knöpfe liegen in der Safe Area und sind zu lesen', async ({ browser }) => {
  const { page } = await openCard(browser, { safeArea: SAFE_AREA });
  await page.screenshot({ path: 'screenshots/film-card.png' });
  await button(page, 'Watch').click();
  await stage(page, 'film');
  for (const time of [5, 9, 14.3, 17.7, 24, 27.8, 31.4, 36.4, 42.7, 52.6, 64.8]) {
    await seek(page, time);
    await expect(text(page).first()).toBeVisible();
    await page.screenshot({ path: `screenshots/film-${String(Math.round(time)).padStart(2, '0')}.png` });
    expect(await inSafeAreas(page, SAFE_AREA), `bei ${time}`).toEqual([]);
    expect(await smallTargets(page), `bei ${time}`).toEqual([]);
    const contrast = await textContrast(page);
    test.info().annotations.push({ type: 'Kontrast', description: `${time} s: ${contrast}` });
    expect(contrast, `Kontrast der Texte bei ${time}`).toBeGreaterThan(4.5);
    const overlap = await page.evaluate(() => {
      const skip = document.querySelector('[data-testid="film"] .skip')?.getBoundingClientRect();
      if (!skip) return false;
      return [...document.querySelectorAll('[data-testid="film-text"] span')].some((line) => {
        const range = document.createRange();
        range.selectNodeContents(line);
        return [...range.getClientRects()].some((box) => box.right > skip.left && box.top < skip.bottom && box.left < skip.right && box.bottom > skip.top);
      });
    });
    expect(overlap, `Text unter „Skip“ bei ${time}`).toBe(false);
  }
});

test('im Querformat und auf kleinen iPhones bleibt alles sichtbar', async ({ browser }) => {
  const { page } = await start(browser, { safeArea: SAFE_AREA_LANDSCAPE });
  await page.setViewportSize({ width: 956, height: 440 });
  for (const time of [14.3, 24, 64.8]) {
    await seek(page, time);
    await page.screenshot({ path: `screenshots/film-quer-${Math.round(time)}.png` });
    expect(await inSafeAreas(page, SAFE_AREA_LANDSCAPE), `quer bei ${time}`).toEqual([]);
  }
  await page.setViewportSize({ width: 375, height: 667 });
  for (const time of [14.3, 64.8]) {
    await seek(page, time);
    await page.screenshot({ path: `screenshots/film-klein-${Math.round(time)}.png` });
    for (const line of await text(page).locator('span').all()) {
      const box = (await line.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect(box.y + box.height).toBeLessThanOrEqual(667);
    }
  }
});

/**
 * Schreibt bei jedem Bild mit, was gleich zu sehen ist: Der Rückruf läuft nach dem des Abspielers und nach allem, was dieser am
 * Dokument geändert hat. Endet bei der Filmzeit `to`.
 */
function watchTexts(page: Page, from: number, to: number) {
  return page.evaluate(
    ([from, to]) =>
      new Promise<{ time: number; shade: number; texts: { words: string; opacity: number; top: number }[] }[]>((resolve) => {
        const { film } = window as unknown as FilmWindow;
        const frames: { time: number; shade: number; texts: { words: string; opacity: number; top: number }[] }[] = [];
        film.runFrom(from!);
        const look = () => {
          const time = film.time();
          // An der Geste ginge es sonst nicht weiter.
          document.querySelector<HTMLElement>('[data-testid="film-hold"]')?.click();
          frames.push({
            time,
            shade: Number(getComputedStyle(document.querySelector('.shade')!).opacity),
            texts: [...document.querySelectorAll('[data-testid="film-text"]')].map((element) => ({
              words: element.textContent!.trim(),
              opacity: Number(getComputedStyle(element).opacity),
              top: element.getBoundingClientRect().top,
            })),
          });
          if (time >= to!) resolve(frames);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
    [from, to],
  );
}

// Zusammen der ganze Film, soweit Texte im Bild stehen.
for (const [from, to] of [[0.1, 11], [12, 19.4], [22.3, 33], [34.5, 44.5], [50.5, 55], [59.8, 63.5]] as const) {
  test(`Texte kommen und gehen weich, kein Bild lang blitzt einer auf (${from} bis ${to} s)`, async ({ browser }) => {
    const { page } = await start(browser);
    const frames = await watchTexts(page, from, to);
    const jumps: string[] = [];
    let last = frames[0]!;
    for (const frame of frames.slice(1)) {
      const seconds = frame.time - last.time;
      // Steiler blendet keine Kurve: 0,7 s Dauer, in der Mitte knapp doppelt so schnell wie im Schnitt.
      const most = seconds * 2.8 + 0.02;
      const before = new Map(last.texts.map((text) => [text.words, text]));
      const now = new Map(frame.texts.map((text) => [text.words, text]));
      for (const words of new Set([...before.keys(), ...now.keys()])) {
        const [old, next] = [before.get(words)?.opacity ?? 0, now.get(words)?.opacity ?? 0];
        if (Math.abs(next - old) > most) jumps.push(`${frame.time.toFixed(2)} s „${words}“: Deckkraft ${old} → ${next}`);
        const move = Math.abs((now.get(words)?.top ?? 0) - (before.get(words)?.top ?? 0));
        if (before.has(words) && now.has(words) && move > seconds * 30 + 0.1) jumps.push(`${frame.time.toFixed(2)} s „${words}“: springt um ${move.toFixed(1)} px`);
      }
      if (Math.abs(frame.shade - last.shade) > most) jumps.push(`${frame.time.toFixed(2)} s Abblende ${last.shade} → ${frame.shade}`);
      last = frame;
    }
    expect(frames.length).toBeGreaterThan(20);
    expect(frames.some(({ texts }) => texts.some(({ opacity }) => opacity > 0.99))).toBe(true);
    expect(jumps).toEqual([]);
  });
}

test('an der Geste wartet der Film; halten lässt das Segel steigen, am Ende führt „Done“ zurück', async ({ browser }) => {
  const { page } = await start(browser, { safeArea: SAFE_AREA });
  expect(await savedTries(page)).toEqual(['casting-off']);
  await runFrom(page, 19.2);
  const hold = page.getByTestId('film-hold');
  await expect(hold).toBeVisible();
  const at = await page.evaluate(() => (window as unknown as FilmWindow).film.time());
  // Der Knopf blendet ein und steht dann ganz da.
  await expect(page.getByTestId('film-hold')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: 'screenshots/film-geste.png' });
  expect(await inSafeAreas(page, SAFE_AREA)).toEqual([]);
  // Nur Halten bringt die Handlung voran.
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => (window as unknown as FilmWindow).film.time())).toBeGreaterThan(at + 0.3);
  await expect(hold).toHaveClass(/held/);
  await page.mouse.up();

  await runFrom(page, 64.5);
  await button(page, 'Done').click();
  await backInApp(page);
  await expect.poll(() => savedReport(page)).toMatchObject({ finished: true });
  expect((await savedReport(page))!.fps).toBeGreaterThan(0);
  expect(await savedTries(page)).toEqual([]);
});

test('ohne Halten geht es an der Geste nicht weiter; ein einfacher Klick (Vorlesehilfe) genügt', async ({ browser }) => {
  const { page } = await start(browser);
  await runFrom(page, 19.2);
  const hold = page.getByTestId('film-hold');
  await expect(hold).toBeVisible();
  const time = () => page.evaluate(() => (window as unknown as FilmWindow).film.time());
  const at = await time();
  await page.waitForTimeout(8000);
  expect(await time()).toBe(at);
  await expect(hold).toBeVisible();
  await expect(button(page, 'Skip')).toBeVisible();
  await hold.evaluate((element: HTMLElement) => element.click());
  await expect(hold).toHaveCount(0);
  await expect(text(page)).toContainText('Two holes', { timeout: timeLimit(20_000) });
});

test('App-Wechsel mitten im Film: Er steht, „Continue“ setzt ihn fort', async ({ browser }) => {
  const { page } = await start(browser);
  const visibility = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  for (const round of [1, 2, 3]) {
    await visibility('hidden');
    await stage(page, 'paused');
    // Beendet iOS die App jetzt im Hintergrund, ist das kein Absturz im Film.
    await expect.poll(() => savedTries(page)).toEqual([]);
    const at = await page.evaluate(() => (window as unknown as FilmWindow).film.time());
    await visibility('visible');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as FilmWindow).film.time()), `Runde ${round}`).toBe(at);
    await button(page, 'Continue').click();
    await stage(page, 'film');
    await expect.poll(() => page.evaluate(() => (window as unknown as FilmWindow).film.time())).toBeGreaterThan(at);
  }
  // iOS nimmt die Grafik am ehesten im Hintergrund weg: Nach der Rückkehr steht der Film trotzdem bereit.
  await visibility('hidden');
  await stage(page, 'paused');
  await page.evaluate(() => (window as unknown as FilmWindow).film.loseContext(true));
  await visibility('visible');
  await button(page, 'Continue').click({ timeout: timeLimit(20_000) });
  await stage(page, 'film');
  await expect.poll(() => page.evaluate(() => (window as unknown as FilmWindow).film.gl()?.isContextLost())).toBe(false);
  await button(page, 'Skip').click();
  await backInApp(page);
  await expect.poll(() => savedReport(page)).toMatchObject({ breaks: 4, lost: 1, finished: false });
});

test('nimmt iOS die Grafik weg, geht es an derselben Stelle weiter – beim dritten Mal nur noch mit den Texten', async ({ browser }) => {
  const { page } = await start(browser);
  // Einmal kommt sie zurück, einmal nicht: Dann hilft ein neues Canvas.
  for (const back of [true, false]) {
    await runFrom(page, 24);
    await page.evaluate((value) => (window as unknown as FilmWindow).film.loseContext(value), back);
    await expect.poll(() => page.evaluate(() => (window as unknown as FilmWindow).film.gl()?.isContextLost() ?? true), { timeout: timeLimit(20_000) }).toBe(false);
    await stage(page, 'film');
    const time = await page.evaluate(() => (window as unknown as FilmWindow).film.time());
    expect(time).toBeGreaterThanOrEqual(24);
    expect(time).toBeLessThan(40);
  }
  // Mitten im Aufblenden eines Texts: In der ruhigen Fassung steht er trotzdem ganz da.
  await seek(page, 23.35);
  await expect(text(page)).toContainText('Two holes');
  expect(Number(await text(page).evaluate((element) => getComputedStyle(element).opacity))).toBeLessThan(0.9);
  await page.evaluate(() => (window as unknown as FilmWindow).film.loseContext(false));
  await stage(page, 'pages');
  await expect(text(page)).toContainText('Two holes');
  await expect(text(page)).toHaveCSS('opacity', '1');
  await expect(text(page)).toHaveCSS('transform', 'none');
  await button(page, 'Skip').click();
  await backInApp(page);
});

test('rechnet ein langsames Gerät das Bild weicher, bleibt es dabei keinen Augenblick leer', async ({ browser }) => {
  const { page } = await start(browser);
  await runFrom(page, 24);
  const seen = await page.evaluate(
    () =>
      new Promise<{ widths: number[]; frames: number; blank: number }>((resolve) => {
        const gl = (window as unknown as FilmWindow).film.gl()!;
        const widths = new Set<number>();
        const pixel = new Uint8Array(4);
        let [frames, blank, after] = [0, 0, 0];
        // Läuft in jedem Bild nach dem Abspieler und bremst ihn: So wird jedes Gerät langsam.
        const look = () => {
          const until = performance.now() + 35;
          while (performance.now() < until);
          frames += 1;
          widths.add(gl.drawingBufferWidth);
          gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (pixel[0]! + pixel[1]! + pixel[2]! === 0) blank += 1;
          if (widths.size > 1) after += 1;
          if (after > 3 || frames > 400) resolve({ widths: [...widths], frames, blank });
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );
  expect(seen.widths.length).toBe(2);
  expect(seen.widths[1]!).toBeLessThan(seen.widths[0]!);
  expect(seen.blank, `leere Bilder von ${seen.frames}`).toBe(0);
});

test('ohne WebGL2 stehen die Texte im Abendhimmel, Seite für Seite bis zum Ende', async ({ browser }) => {
  const { page } = await openCard(browser, { safeArea: SAFE_AREA }, (p) =>
    p.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = (() => null) as never;
    }),
  );
  await button(page, 'Watch').click();
  await stage(page, 'pages');
  await expect(text(page)).toContainText('The bus goes home by freighter.');
  await checkScreen(page, 'film-ohne-bild');
  let pages = 1;
  while (await button(page, 'Next').isVisible()) {
    await button(page, 'Next').click();
    pages += 1;
  }
  expect(pages).toBeGreaterThan(5);
  await expect(text(page).last()).toContainText('Về nhà mình');
  await page.screenshot({ path: 'screenshots/film-ohne-bild-ende.png' });
  await button(page, 'Done').click();
  await backInApp(page);
});

test('wer weniger Bewegung wünscht, blättert durch Standbilder', async ({ browser }) => {
  const { page } = await openCard(browser, { safeArea: SAFE_AREA }, (p) => p.emulateMedia({ reducedMotion: 'reduce' }));
  await button(page, 'Watch').click();
  await stage(page, 'pages');
  await expect(scene(page).locator('canvas')).toBeVisible();
  const total = 9;
  for (let index = 0; index < total; index += 1) {
    // Die Überblendung dauert 0,9 s; auf langsamen Rechnern zählt ihr letztes Bild.
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `screenshots/film-ruhig-${index}.png` });
    expect(await inSafeAreas(page, SAFE_AREA), `Seite ${index}`).toEqual([]);
    await button(page, index === total - 1 ? 'Done' : 'Next').click();
  }
  await backInApp(page);
});

test('endet die App mitten im Film, startet er nicht noch einmal genauso: Zuerst kommt die ruhige Fassung', async ({ browser }) => {
  const { page } = await start(browser);
  await expect.poll(() => savedTries(page)).toEqual(['casting-off']);
  await page.reload();
  // Die App selbst ist wie immer da, kein Film startet von selbst.
  await expect(scene(page)).toHaveCount(0);
  await openSettings(page);
  await openFilm(page);
  await expect(button(page, 'Try the film again')).toBeVisible();
  await page.screenshot({ path: 'screenshots/film-nach-absturz.png' });
  await button(page, 'Read it quietly').click();
  await stage(page, 'pages');
  await button(page, 'Skip').click();
  await backInApp(page);
  expect(await savedTries(page)).toEqual([]);
});

test('kann das Gerät nichts sichern, läuft der Film trotzdem und lässt sich schließen', async ({ browser }) => {
  const { page } = await openCard(browser);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('voll', 'QuotaExceededError');
    };
  });
  await button(page, 'Watch').click();
  await stage(page, 'film');
  await button(page, 'Skip').click();
  await expect(scene(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
});

test('ohne Netz ist der Film da, auch wenn er noch nie lief', async ({ browser }) => {
  const { context, page } = await phone(browser);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await openSettings(page);
  await openFilm(page);
  await button(page, 'Watch').click();
  await stage(page, 'film');
  await button(page, 'Skip').click();
  await expect(scene(page)).toHaveCount(0);
});

test('im veröffentlichten Build ist der Film ein eigener Teil, liegt im Precache – und die Test-Griffe fehlen', () => {
  const root = 'dist-e2e/current';
  const parts = readdirSync(`${root}/assets`).filter((name) => name.endsWith('.js'));
  const read = (name: string) => readFileSync(`${root}/assets/${name}`, 'utf8');
  const shader = '#version 300 es';
  const film = parts.filter((name) => read(name).includes(shader));
  expect(film).toHaveLength(1);
  expect(film[0]).not.toMatch(/^index-/);
  expect(statSync(`${root}/assets/${film[0]}`).size).toBeLessThan(600_000);
  expect(readFileSync(`${root}/sw.js`, 'utf8')).toContain(film[0]!);
  // Die Griffe heißen nirgends sonst so; im Test-Build stehen sie.
  const test = readdirSync('dist-e2e/next/assets').filter((name) => name.endsWith('.js'));
  for (const hook of ['runFrom', 'playFilm']) {
    expect(parts.filter((name) => read(name).includes(hook)), hook).toEqual([]);
    expect(test.some((name) => readFileSync(`dist-e2e/next/assets/${name}`, 'utf8').includes(hook)), hook).toBe(true);
  }
});
