// Der Auftakt von Kapitel 2 (Produktions-Build, echte Inhalte): Der Bus steht am Abend vor dem Haus. Jeder sieht ihn
// einmal auf seinem Gerät, sobald das Kapitel läuft; "Let's go" lässt den Bus losfahren und führt nach Home, nach Hamburg.
// Dass vor dem Wechsel nichts davon zu sehen ist, prüft chapter-end.spec.ts; den Weg über "Update" old-app.spec.ts.
import { mkdir, readFile } from 'node:fs/promises';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { type Content, isTrip } from '../shared/content-schema.ts';
import {
  closePhones,
  daysLater,
  finishChapter,
  motions,
  openingScene,
  openTab,
  pair,
  passOpening,
  type Phone,
  type PhoneOptions,
  recordMotion,
  refresh,
  returnToApp,
  SAFE_AREA,
  SAFE_AREA_LANDSCAPE,
  type SafeArea,
  testRoute,
} from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { timeLimit } from './time-limit.ts';

test.beforeAll(() => mkdir('screenshots', { recursive: true }));
test.afterEach(closePhones);
test.describe.configure({ timeout: timeLimit(120_000) });

const content = JSON.parse(await readFile('generated/content.json', 'utf8')) as Content;
const trip = content.chapters.find((chapter) => chapter.number === 2)!;
if (!isTrip(trip) || !trip.opening) throw new Error('Kapitel 2 ist keine Reise mit Auftakt');
const { opening } = trip;
const hamburg = trip.route.stops[0]!;

/** Zwei Geräte am Tag nach Kapitel 1: Der erste Abgleich bringt Kapitel 2. */
async function chapterTwo(browser: Browser, options: PhoneOptions = {}): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA, keepOpening: true, ...options });
  await finishChapter(a);
  await daysLater([a, b], 1);
  return { a, b };
}

/** Die Szene ist vollständig da: Kapitel, Titel, Text und ein Knopf, der ganz im Bild liegt. */
async function expectOpening(page: Page): Promise<void> {
  const scene = openingScene(page);
  await expect(scene.getByRole('heading', { level: 2 })).toHaveText(`${trip.title} ${trip.titleVi}`);
  await expect(scene).toContainText(`Chapter ${trip.number}`);
  await expect(scene).toContainText(opening.text);
  await expect(scene.getByRole('button', { name: "Let's go" })).toBeInViewport({ ratio: 1 });
}

/** Home der Reise am ersten Halt, nichts mehr darüber. */
async function expectHamburg(page: Page): Promise<void> {
  await expect(openingScene(page)).toHaveCount(0);
  await expect(page.getByTestId('trip-map')).toBeVisible();
  await expect(page.getByTestId('progress')).toContainText(`Stop 1 of ${trip.route!.stops.length} · ${hamburg.name}`);
}

test('Kapitel 2 beginnt mit dem Auftakt, einmal je Gerät: "Let\'s go" führt nach Hamburg, nach einem Neustart kommt er nicht wieder', async ({ browser }) => {
  const { a, b } = await chapterTwo(browser);
  for (const { page } of [a, b]) {
    await openTab(page, 'Today');
    await refresh(page);
    await expectOpening(page);
  }
  await checkScreen(a.page, 'opening');

  // Der Knopf führt nach Home, auch wenn vorher ein anderer Reiter offen war; der Bus fährt dabei davon (wann er aus dem Bild
  // ist, prüft src/lib/motion.test.ts). Solange er fährt, bleibt die Szene vor der App: Wer dabei auf den Bildschirm tippt,
  // trifft nichts dahinter. Alles in einem Schritt in der Seite – so hängt es nicht daran, wie schnell der Test nachfragt.
  const leaving = await openingScene(a.page).evaluate(async (cover) => {
    const bus = cover.querySelector('.front')!;
    // Wohin die Ebene mit dem Bus fährt; leer, solange Svelte die Bewegung noch vorbereitet.
    const way = () => bus.getAnimations().flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes()).flatMap((frame) => (frame.transform ? [String(frame.transform)] : []));
    cover.querySelector('button')!.click();
    while (way().length === 0 && cover.isConnected) await new Promise((resolve) => setTimeout(resolve, 5));
    const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 60);
    return { covered: cover.contains(hit), end: way().at(-1) };
  });
  expect(leaving).toEqual({ covered: true, end: expect.stringMatching(/^translateX\(-1\d\d(\.\d+)?%\)$/) });
  await expect(openingScene(a.page)).toHaveCount(0, { timeout: timeLimit(10_000) });
  await expectHamburg(a.page);

  // Auf dem anderen Gerät steht er noch, auch nach einem weiteren Abgleich und nach einem Neustart.
  await returnToApp(b.page);
  await expectOpening(b.page);
  await b.page.reload();
  await expectOpening(b.page);
  await passOpening(b.page);

  for (const { page } of [a, b]) {
    await page.reload();
    await expectHamburg(page);
    await refresh(page);
    await expectHamburg(page);
  }
});

test('wer Kapitel 2 schon begonnen hat, sieht den Auftakt noch; nach dem ersten Halt kommt er nicht mehr', async ({ browser }) => {
  const { a, b } = await chapterTwo(browser);
  await refresh(a.page);
  await passOpening(a.page);

  // B war seit dem Ende von Kapitel 1 nicht in der App; inzwischen läuft die dritte Aufgabe.
  await testRoute(a, 'open-task', `&task=${trip.taskOrder[2]!}`);
  await returnToApp(b.page);
  await expectOpening(b.page);

  // B lässt ihn stehen, das Paar kommt am zweiten Halt an (die Szene des Meilensteins gilt dabei als gesehen): Der Auftakt geht von selbst.
  await testRoute(a, 'open-task', `&task=${trip.taskOrder[trip.milestones[0]!]!}`);
  await returnToApp(b.page);
  await expect(b.page.getByTestId('progress')).toContainText('Stop 2 of');
  await expect(openingScene(b.page)).toHaveCount(0);
  await b.page.reload();
  await expect(b.page.getByTestId('progress')).toContainText('Stop 2 of');
  await expect(openingScene(b.page)).toHaveCount(0);
});

test('kann das Gerät den Merker nicht sichern, geht es trotzdem los – niemand sitzt hinter der Szene fest', async ({ browser }) => {
  const { a } = await chapterTwo(browser);
  await refresh(a.page);
  await expectOpening(a.page);
  // Ab jetzt nimmt der Speicher des Geräts nichts mehr an.
  await a.page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('voll', 'QuotaExceededError');
    };
  });
  await passOpening(a.page);
  await expectHamburg(a.page);
  await openTab(a.page, 'Today');
  await expect(openingScene(a.page)).toHaveCount(0);
});

test('mit "Bewegung reduzieren" fährt nichts: Nach "Let\'s go" ist Home sofort da', async ({ browser }) => {
  const { a } = await chapterTwo(browser);
  await a.page.emulateMedia({ reducedMotion: 'reduce' });
  await refresh(a.page);
  await recordMotion(a.page);
  await passOpening(a.page);
  expect((await motions(a.page)).filter((motion) => motion.ms > 0)).toEqual([]);
  await expectHamburg(a.page);
});

test('Sichtprüfung: vom kleinsten iPhone bis zum größten, hoch und quer, liegen Text und Knopf frei, nichts rollt, keine doppelte id', async ({ browser }) => {
  const { a } = await chapterTwo(browser);
  const { page } = a;
  await refresh(page);
  await expectOpening(page);

  const tidy = async (where: string) => {
    const over = await openingScene(page).evaluate((cover) => {
      const scene = cover.firstElementChild!;
      return { wide: scene.scrollWidth - scene.clientWidth, high: scene.scrollHeight - scene.clientHeight };
    });
    expect(over.wide, `${where}: waagerechtes Rollen`).toBeLessThanOrEqual(0);
    // Der Knopf liegt auf der Straße unter dem Bus, der Text endet über dem Haus: Beides passt ohne Rollen auf den Bildschirm.
    expect(over.high, `${where}: senkrechtes Rollen`).toBeLessThanOrEqual(0);
    const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((element) => element.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), `${where}: doppelte ids`).toEqual([]);
  };
  /** Bildschirme der iPhones mit ihren Rändern; das Bild landet unter screenshots/opening-<name>.png. */
  const screens: { name: string; width: number; height: number; area: SafeArea }[] = [
    { name: 'large', width: 440, height: 956, area: SAFE_AREA },
    { name: 'narrow', width: 375, height: 812, area: SAFE_AREA },
    { name: 'small', width: 375, height: 667, area: { top: 20, right: 0, bottom: 0, left: 0 } },
    { name: 'landscape', width: 956, height: 440, area: SAFE_AREA_LANDSCAPE },
    { name: 'narrow-landscape', width: 812, height: 375, area: { top: 0, right: 50, bottom: 21, left: 50 } },
    { name: 'small-landscape', width: 667, height: 375, area: { top: 0, right: 0, bottom: 0, left: 0 } },
  ];
  for (const { name, width, height, area } of screens) {
    await page.setViewportSize({ width, height });
    await page.evaluate((area) => {
      const style = document.createElement('style');
      style.textContent = `:root{--safe-top:${area.top}px !important;--safe-right:${area.right}px !important;--safe-bottom:${area.bottom}px !important;--safe-left:${area.left}px !important}`;
      document.documentElement.append(style);
    }, area);
    await expectOpening(page);
    await checkScreen(page, `opening-${name}`, area);
    await tidy(`${width}×${height}`);
  }
});
