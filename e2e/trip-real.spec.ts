// Der Bus der echten Reise (Kapitel 2 aus content/, Produktions-Build, Projekt "webkit-iphone"), gesehen im Endstand:
// nach einem durchgespielten Kapitel (20 Bauzug-Stücke und alle sieben Dekostücke) und mit jedem Platz belegt (Hilfsroute
// fill-house, die Obergrenze). Je bei 440×956 mit Safe Area, 375 px Breite und im Querformat: nichts in den Rändern,
// Tap-Ziele groß genug, keine doppelte id, kein waagerechtes Rollen. Die Bilder liegen in screenshots/ (trip-real-…).
import { mkdir, readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { type Content, isTrip } from '../shared/content-schema.ts';
import {
  closePhones,
  daysLater,
  finishChapter,
  finishChapters,
  openTab,
  openTabPastMilestone,
  pair,
  pieceInHouse,
  refresh,
  returnToApp,
  SAFE_AREA,
  SAFE_AREA_LANDSCAPE,
  type SafeArea,
  testRoute,
} from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

const content = JSON.parse(await readFile('generated/content.json', 'utf8')) as Content;
const trip = content.chapters.find((chapter) => chapter.number === 2)!;
if (!isTrip(trip)) throw new Error('Kapitel 2 ist keine Reise');
const spots = trip.rooms.flatMap((room) => room.spots);
const decorations = trip.pieces.filter((piece) => piece.milestone !== undefined);
/** Bauzüge: jede n-te Aufgabe (`build.every`). */
const turns = Math.floor(trip.tasks.length / (trip.build.every ?? 1));

const map = (page: Page) => page.getByTestId('trip-map');
const bus = (page: Page) => page.getByTestId('bus');
const pan = (page: Page) => page.getByTestId('bus-pan');

/** Wo der Wischbereich steht: Rollstand, sichtbare Breite, ganze Breite. */
const panState = (page: Page) => pan(page).evaluate((element) => ({ left: element.scrollLeft, view: element.clientWidth, full: element.scrollWidth }));

/** Eine doppelte id im DOM würde Zeichnungen ineinander greifen lassen. */
async function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
}

/** Kein waagerechtes Rollen, weder auf der Seite noch im Inhaltsbereich. */
async function expectNoSideScroll(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), where).toBeLessThanOrEqual(0);
  expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth), `${where} im Inhaltsbereich`).toBeLessThanOrEqual(0);
}

/** Liegt die Mitte dieses Platzes in der Höhe des Inhaltsbereichs, also zwischen Kopf- und Fußleiste? */
async function inHeight(page: Page, spotId: string): Promise<boolean> {
  const spot = await page.locator(`svg[data-piece][data-spot="${spotId}"]`).boundingBox();
  const main = await page.locator('main').boundingBox();
  if (!spot || !main) return false;
  const middle = spot.y + spot.height / 2;
  return middle > main.y && middle < main.y + main.height;
}

/**
 * Die Safe Area links und rechts vom Bus: Dort fängt ein Wächter den Tipp ab, bei jedem Rollstand. Er liegt im
 * Wischbereich – sonst ließe sich der Bus von dort nicht wischen (eine Geste rollt nur, was über ihr im DOM steht).
 */
async function expectGuarded(page: Page, name: string, area: SafeArea): Promise<void> {
  const { view, full } = await panState(page);
  for (const left of [0, (full - view) / 2, full - view]) {
    await pan(page).evaluate((element, to) => element.scrollTo({ left: to, behavior: 'instant' }), left);
    const edges = await pan(page).evaluate((element, { left, right }) => {
      const box = element.getBoundingClientRect();
      const main = element.closest('main')!.getBoundingClientRect();
      const y = (Math.max(box.top, main.top) + Math.min(box.bottom, main.bottom)) / 2;
      return [left / 2, window.innerWidth - right / 2].map((x) => {
        const hit = document.elementFromPoint(x, y);
        return { guard: hit?.classList.contains('guard') ?? false, inPan: element.contains(hit) };
      });
    }, area);
    expect(edges, `${name}: Wächter bei Rollstand ${Math.round(left)}`).toEqual([
      { guard: true, inPan: true },
      { guard: true, inPan: true },
    ]);
  }
  await pan(page).evaluate((element) => element.scrollTo({ left: 0, behavior: 'instant' }));
}

/** Das Querformat eines großen iPhones samt Rändern an den Seiten. */
async function landscape(page: Page): Promise<void> {
  await page.setViewportSize({ width: 956, height: 440 });
  await page.evaluate((area) => {
    const style = document.createElement('style');
    style.textContent = `:root{--safe-top:${area.top}px !important;--safe-right:${area.right}px !important;--safe-bottom:${area.bottom}px !important;--safe-left:${area.left}px !important}`;
    document.documentElement.append(style);
  }, SAFE_AREA_LANDSCAPE);
}

/**
 * Home der Reise: Kopf, Karte und Bus (beide Enden des Wischbereichs), je mit Rändern und Tap-Zielen, ohne doppelte id.
 * Im Querformat passt nur ein Teil des Busses auf den Bildschirm: Dort kommt jeder Raum (Dach, innen, draußen) einzeln dran.
 */
async function checkHome(page: Page, name: string, area?: SafeArea): Promise<void> {
  await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await checkScreen(page, `${name}-top`, area);
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, `${name}-map`, area);
  await bus(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, `${name}-bus`, area);
  const before = await panState(page);
  // Der Bus der echten Reise ist breiter als der Bildschirm: Er lässt sich wischen, und auch sein Ende gehört geprüft.
  expect(before.full, `${name}: der Bus lässt sich wischen`).toBeGreaterThan(before.view + 1);
  await pan(page).evaluate((element) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }));
  await checkScreen(page, `${name}-bus-end`, area);
  await pan(page).evaluate((element) => element.scrollTo({ left: 0, behavior: 'instant' }));
  if (area) {
    for (const room of trip!.rooms) {
      await bus(page).locator(`[data-room="${room.id}"]`).evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
      for (const spot of room.spots) expect(await inHeight(page, spot.id), `${name}: ${spot.id} liegt im Bild`).toBe(true);
      for (const end of ['start', 'end'] as const) {
        await pan(page).evaluate((element, right) => element.scrollTo({ left: right ? element.scrollWidth : 0, behavior: 'instant' }), end === 'end');
        await checkScreen(page, `${name}-${room.id}-${end}`, area);
      }
    }
    await pan(page).evaluate((element) => element.scrollTo({ left: 0, behavior: 'instant' }));
    await expectGuarded(page, name, area);
  }
  expect(await duplicateIds(page), `${name}: doppelte ids`).toEqual([]);
  await expectNoSideScroll(page, name);
}

/** Dasselbe Bild bei 440×956, 375 px Breite und im Querformat. */
async function checkEverywhere(page: Page, name: string): Promise<void> {
  await page.setViewportSize({ width: 440, height: 956 });
  await checkHome(page, `trip-real-${name}`);
  await page.setViewportSize({ width: 375, height: 812 });
  await checkHome(page, `trip-real-${name}-narrow`);
  await landscape(page);
  await checkHome(page, `trip-real-${name}-landscape`, SAFE_AREA_LANDSCAPE);
}

test('der Bus im Endstand von Kapitel 2: 20 Stücke aus Bauzügen und alle Dekostücke – nichts in den Rändern, keine doppelte id', async ({ browser }) => {
  test.setTimeout(timeLimit(180_000));
  await mkdir('screenshots', { recursive: true });
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  // Kapitel 1 und 2 auf dem Server ganz gespielt: jeder Bauzug gewählt und platziert, jedes Dekostück aufgestellt.
  await finishChapters(a, b, 2);
  await returnToApp(a.page);
  await openTabPastMilestone(a.page, 'Home');
  await expect(map(a.page)).toBeVisible();

  // Der Endstand: jeder Platz besetzt, davon `turns` Stücke aus Bauzügen und alle Dekostücke.
  const standing = a.page.locator('svg[data-piece][data-spot]');
  await expect(standing).toHaveCount(spots.length);
  expect(turns + decorations.length, 'Plätze = Bauzüge + Dekostücke').toBe(spots.length);
  for (const piece of decorations) await expect(pieceInHouse(a.page, piece.id), `Dekostück ${piece.id}`).toHaveCount(1);

  await checkEverywhere(a.page, 'end');
});

test('der Bus ganz belegt (fill-house, Obergrenze): jeder Platz besetzt – nichts in den Rändern, keine doppelte id', async ({ browser }) => {
  test.setTimeout(timeLimit(180_000));
  await mkdir('screenshots', { recursive: true });
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  // Kapitel 2 beginnt am Tag nach Kapitel 1; dort jeden freien Platz besetzen.
  await finishChapter(a);
  await daysLater([a, b], 1);
  await refresh(a.page);
  await testRoute(a, 'fill-house');
  await returnToApp(a.page);
  await openTabPastMilestone(a.page, 'Home');
  await expect(map(a.page)).toBeVisible();
  await expect(a.page.locator('svg[data-piece][data-spot]')).toHaveCount(spots.length);

  await checkEverywhere(a.page, 'full');
});
