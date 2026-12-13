// Reisetagebuch (Phase 10) mit zwei Geräten über die Oberfläche – gegen den Build mit Testkapitel (Projekt
// "webkit-chapters"). Die Test-Reise "Test Trip" (hinter den echten Kapiteln, Präfix t3-, e2e/test-chapters.ts) hat zwölf Halte zu je zwei Aufgaben (scripts/test-chapter.ts):
// Halt 1 (Hamburg) Foto für beide und "Dies oder das", Halt 2 Notiz von a und "Wer von uns", Halt 3 ein Rätsel und
// eine Frage, Halt 4 eine Aufgabe im echten Leben und ein Rätsel. Gespielt wird bis in Halt 5; das Tagebuch muss
// dabei genau die Fotos, Notizen und aufgedeckten Fragen zeigen – nichts Verborgenes, nichts anderes.
import { mkdir } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { TRIP_PREFIX } from '../scripts/test-chapter.ts';
import {
  closePhones,
  daysLater,
  finishTask,
  openTabPastMilestone,
  passMilestone,
  type Phone,
  refresh,
  returnToApp,
  SAFE_AREA_LANDSCAPE,
  type SafeArea,
  tripChapter,
  tripStartDay,
} from './phones.ts';
import { nameInText } from '../src/lib/trip.ts';
import { checkScreen } from './screen-checks.ts';
import { testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

// Ausdrücklich die Test-Reise, nicht die echte Reise aus content/.
const { trip } = testChapters();
const stops = trip.route.stops;
const [HAMBURG, ALPS, TUSCANY, PROVENCE] = [stops[0]!, stops[1]!, stops[2]!, stops[3]!];
const scene = (milestone: number) => trip.story.find((s) => s.milestone === milestone)!;

const EITHER = trip.tasks.find((t) => t.id === `${TRIP_PREFIX}knowme-either`)!;
if (EITHER.type !== 'knowme' || EITHER.answer.kind !== 'choice') throw new Error('Testreise ohne "Dies oder das"');
const [FIRST, SECOND] = EITHER.answer.options as [string, string];
const NOTE = 'A picnic by the lake, with too many snacks.';

// ---------------------------------------------------------------- Handgriffe

/** Ein JPEG, wie es eine Kamera liefert, im Test-Browser auf ein Canvas gezeichnet (kleiner als in share.spec: hier zählt die Seite). */
async function cameraShot(page: Page, seed: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ({ seed }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 600;
      const g = canvas.getContext('2d')!;
      const sky = g.createLinearGradient(0, 0, 0, 600);
      sky.addColorStop(0, `hsl(${(seed * 70) % 360} 55% 35%)`);
      sky.addColorStop(1, `hsl(${(seed * 70 + 40) % 360} 70% 70%)`);
      g.fillStyle = sky;
      g.fillRect(0, 0, 900, 600);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(200 + seed * 120, 180, 60, 0, Math.PI * 2);
      g.fill();
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.9));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    },
    { seed },
  );
  return Buffer.from(base64, 'base64');
}

/** Das Foto der Foto-Aufgabe über die Oberfläche: Bild wählen, Zeile dazu, abschicken. */
async function sendPhoto(page: Page, seed: number, caption: string): Promise<void> {
  await openTabPastMilestone(page, 'Today');
  const buffer = await cameraShot(page, seed);
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'shot.jpg', mimeType: 'image/jpeg', buffer });
  await page.getByTestId('share-text').locator('input').fill(caption);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

/**
 * Eine Frage "Dies oder das": die eigene Antwort und der Tipp, dann abgeben. Fertig erst, wenn der Server die Abgabe
 * hat – der Erste wartet dann auf den anderen, beim Zweiten ist die Frage aufgedeckt. Sonst holte das andere Gerät
 * mit "Refresh" womöglich noch den Stand davor (die Abgabe reist im Hintergrund).
 */
async function answerEither(page: Page, own: string, guess: string): Promise<void> {
  await openTabPastMilestone(page, 'Today');
  const task = await page.getByTestId('task').getAttribute('data-task');
  await page.getByTestId('knowme-own').getByRole('radio', { name: own, exact: true }).click();
  await page.getByTestId('knowme-guess').getByRole('radio', { name: guess, exact: true }).click();
  await page.getByRole('button', { name: 'Lock it in' }).click();
  // Aufgedeckte Fragen früherer Kapitel stehen auch auf Today: nur die eigene zählt.
  await expect(page.getByTestId('task-waiting').or(page.locator(`[data-testid="reveal"][data-task="${task}"]`))).toBeVisible();
}

/** Eine Meilenstein-Szene deckt die ganze App zu: erst weitergehen, dann bedienen. */
async function passScenes(...phones: Phone[]): Promise<void> {
  for (const { page } of phones) await passMilestone(page);
}

/** Der Tag der gestellten Serverzeit, in Tagen nach heute; `tripChapter` hört bei `tripStartDay()` auf. */
let day = tripStartDay();

/** Ein neuer Tag beginnt: Die nächste Aufgabe erscheint, sobald die laufende erledigt ist (nicht vorher). Beide Geräte gleichen ab. */
async function next(a: Phone, b: Phone): Promise<void> {
  await passScenes(a, b);
  day += 1;
  await daysLater([a, b], day);
  for (const { page } of [a, b]) await refresh(page);
}

/** Beide erledigen die laufende Aufgabe auf dem Server (Hilfsroute); b holt den Stand danach. */
async function play(a: Phone, b: Phone): Promise<void> {
  await passScenes(a, b);
  await finishTask(a);
  await refresh(b.page);
}

/** Öffnet das Tagebuch mit dem Knopf auf Home; es steht dann am aktuellen Halt. */
async function openJournal(page: Page): Promise<void> {
  await openTabPastMilestone(page, 'Home');
  await page.getByTestId('journal-button').click();
  await expect(page.getByTestId('journal')).toBeVisible();
}

const journal = (page: Page) => page.getByTestId('journal');
const items = (page: Page, kind?: string) => page.locator(kind ? `[data-testid="journal-item"][data-kind="${kind}"]` : '[data-testid="journal-item"]');

/** Eine doppelte id im DOM würde Zeichnungen ineinander greifen lassen. */
async function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
}

/** Nichts rollt waagerecht. */
async function scrollsSideways(page: Page): Promise<boolean> {
  return page.locator('main').evaluate((main) => main.scrollWidth > main.clientWidth + 1);
}

/** Querformat: größerer Bildschirm und die Ränder eines iPhones, das auf der Seite liegt. */
async function landscape(page: Page): Promise<void> {
  await page.setViewportSize({ width: 956, height: 440 });
  await page.evaluate((area: SafeArea) => {
    const style = document.createElement('style');
    style.textContent = `:root{--safe-top:${area.top}px !important;--safe-right:${area.right}px !important;--safe-bottom:${area.bottom}px !important;--safe-left:${area.left}px !important}`;
    document.documentElement.append(style);
  }, SAFE_AREA_LANDSCAPE);
}

const scrollToEnd = (page: Page) => page.locator('main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
const scrollToTop = (page: Page) => page.locator('main').evaluate((main) => main.scrollTo(0, 0));

// ---------------------------------------------------------------- Test

test('Tagebuch: Postkarte, Fotos, Fragen und Szene je Halt – nur Erledigtes, nur erreichte Halte', async ({ browser }) => {
  test.setTimeout(timeLimit(420_000));
  await mkdir('screenshots', { recursive: true });
  day = tripStartDay();
  const { a, b } = await tripChapter(browser);

  // ---- Halt 1, noch leer: Postkarte da, Seite wartet auf ihre Einträge.
  await openJournal(a.page);
  await expect(journal(a.page)).toHaveAttribute('data-stop', HAMBURG.id);
  await expect(a.page.getByText('Stop 1 of 12')).toBeVisible();
  await expect(a.page.getByRole('heading', { level: 2, name: HAMBURG.name })).toBeVisible();
  await expect(a.page.getByTestId('postcard')).toHaveCount(1);
  await expect(a.page.getByText(`Greetings from ${HAMBURG.name}`)).toBeVisible();
  await expect(a.page.getByTestId('postcard')).toContainText(HAMBURG.postcard.text);
  await expect(a.page.getByTestId('postcard').locator('svg').first()).toHaveAttribute('viewBox', /./);
  await expect(items(a.page)).toHaveCount(0);
  await expect(a.page.getByTestId('journal-empty')).toBeVisible();
  await expect(a.page.getByTestId('journal-scene')).toHaveCount(0);
  await expect(a.page.getByText(`This page is finished when you leave ${HAMBURG.name}.`)).toBeVisible();
  // Es gibt erst einen Halt: nirgends zum Blättern.
  await expect(a.page.getByTestId('journal-prev')).toHaveCount(0);
  await expect(a.page.getByTestId('journal-next')).toHaveCount(0);
  expect(await duplicateIds(a.page)).toEqual([]);
  await checkScreen(a.page, 'journal-empty');
  await a.page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(journal(a.page)).toHaveCount(0);
  await expect(a.page.getByTestId('journal-button')).toBeVisible();

  // ---- Das Foto für beide: a schickt, b noch nicht – das offene Foto steht in keinem Tagebuch.
  await sendPhoto(a.page, 1, 'Cranes over the harbour');
  await expect(a.page.getByTestId('task-waiting')).toBeVisible();
  await refresh(b.page);
  await openJournal(a.page);
  await expect(items(a.page)).toHaveCount(0);
  await expect(a.page.locator('[data-testid="photo"]')).toHaveCount(0);
  await openJournal(b.page);
  await expect(items(b.page)).toHaveCount(0);
  await expect(b.page.locator('[data-testid="photo"]')).toHaveCount(0);
  await expect(b.page.getByText('Cranes over the harbour')).toHaveCount(0);

  await sendPhoto(b.page, 2, 'Fish roll for breakfast');
  await expect(b.page.getByTestId('shared')).toBeVisible();
  await refresh(a.page);

  // Jetzt liegen beide Abzüge im Tagebuch, mit Zeile und Namen; die Szene gibt es noch nicht.
  for (const { page } of [a, b]) {
    await openJournal(page);
    await expect(items(page)).toHaveCount(1);
    await expect(items(page, 'photo')).toHaveCount(1);
    await expect(items(page, 'photo').locator('[data-testid="photo"] img')).toHaveCount(2);
    await expect(items(page, 'photo')).toContainText('Cranes over the harbour');
    await expect(items(page, 'photo')).toContainText('Fish roll for breakfast');
    await expect(items(page, 'photo')).toContainText('Ada');
    await expect(items(page, 'photo')).toContainText('Bao');
    await expect(page.getByTestId('journal-scene')).toHaveCount(0);
    await expect(page.getByTestId('journal-empty')).toHaveCount(0);
  }

  // ---- Die Frage: erst nach der Abgabe beider im Tagebuch, mit beiden Antworten und dem Herz.
  await next(a, b);
  await answerEither(a.page, FIRST, SECOND);
  await refresh(b.page);
  await openJournal(a.page);
  await expect(items(a.page, 'question')).toHaveCount(0);
  await answerEither(b.page, SECOND, SECOND);
  await refresh(a.page);
  // Mit der Frage ist Meilenstein 2 erreicht: Die Szene des Halts liegt am Ende der Seite.
  for (const { page } of [a, b]) {
    await openJournal(page);
    await expect(items(page)).toHaveCount(2);
    const question = items(page, 'question');
    await expect(question).toHaveCount(1);
    await expect(question).toContainText(EITHER.question);
    await expect(question).toContainText('We asked each other');
    await expect(question.locator('[data-slot="a"]')).toHaveText(FIRST);
    await expect(question.locator('[data-slot="b"]')).toHaveText(SECOND);
    // b hat a richtig getippt? Nein (b tippte SECOND, a antwortete FIRST); a hat b richtig getippt: ein Herz für Ada.
    await expect(question.getByTestId('journal-hearts')).toHaveCount(1);
    await expect(question.getByTestId('journal-hearts')).toContainText('Ada guessed it');
    await expect(page.getByTestId('journal-scene')).toContainText(scene(2).title);
    await expect(page.getByTestId('journal-scene')).toContainText(scene(2).text.slice(0, 40));
    await expect(page.getByText(`This page is finished when you leave ${HAMBURG.name}.`)).toHaveCount(0);
    // Die Reihenfolge ist die der Aufgaben: erst das Foto, dann die Frage.
    await expect(page.getByTestId('journal-item')).toHaveText([/Cranes over the harbour/, /We asked each other/]);
  }

  // ---- Sichtprüfung Hamburg, Hochformat: oben, in der Mitte, am Ende.
  await scrollToTop(a.page);
  await checkScreen(a.page, 'journal-hamburg');
  await a.page.getByTestId('journal-item').first().scrollIntoViewIfNeeded();
  await checkScreen(a.page, 'journal-hamburg-photos');
  await scrollToEnd(a.page);
  await checkScreen(a.page, 'journal-hamburg-end');
  expect(await duplicateIds(a.page)).toEqual([]);
  expect(await scrollsSideways(a.page)).toBe(false);

  // ---- Halt 2 (Alps): Mit der ersten Aufgabe kommt die Ankunft; vorher gab es keinen Weg dorthin.
  await expect(a.page.getByTestId('journal-next')).toHaveCount(0);
  await next(a, b);
  await openJournal(a.page);
  await expect(journal(a.page)).toHaveAttribute('data-stop', ALPS.id);
  await expect(a.page.getByText('Stop 2 of 12')).toBeVisible();
  await expect(a.page.getByText(`Greetings from ${nameInText(ALPS)}`)).toBeVisible();
  await expect(items(a.page)).toHaveCount(0);
  // Zurück nach Hamburg und wieder vor – und nirgends weiter als bis hierher.
  await expect(a.page.getByTestId('journal-next')).toHaveCount(0);
  await a.page.getByTestId('journal-prev').click();
  await expect(journal(a.page)).toHaveAttribute('data-stop', HAMBURG.id);
  await expect(a.page.getByTestId('journal-prev')).toHaveCount(0);
  await expect(a.page.getByTestId('journal-next')).toBeVisible();
  await expect(a.page.getByTestId('journal-next')).toContainText(ALPS.name);
  await expect(items(a.page)).toHaveCount(2);
  await a.page.getByTestId('journal-next').click();
  await expect(journal(a.page)).toHaveAttribute('data-stop', ALPS.id);
  await expect(a.page.getByTestId('journal-prev')).toContainText(HAMBURG.name);

  // Die Notiz schreibt nur a; mit ihrer Abgabe ist die Aufgabe erledigt und der Zettel im Tagebuch beider.
  await openTabPastMilestone(a.page, 'Today');
  await a.page.getByTestId('share-text').locator('textarea').fill(NOTE);
  await a.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(a.page.getByTestId('shared')).toBeVisible();
  await refresh(b.page);
  // Die Frage danach spielen beide wie zwei Spieler (Hilfsroute): Meilenstein 4, und mit dem neuen Tag ist Halt 3 erreicht.
  await play(a, b);
  for (const { page } of [a, b]) {
    await openJournal(page);
    await expect(journal(page)).toHaveAttribute('data-stop', TUSCANY.id);
    await expect(page.getByText('Stop 3 of 12')).toBeVisible();
    await expect(items(page)).toHaveCount(0);
    await expect(page.getByTestId('journal-pending')).toBeVisible();
    await page.getByTestId('journal-prev').click();
    await expect(journal(page)).toHaveAttribute('data-stop', ALPS.id);
    await expect(items(page)).toHaveCount(2);
    await expect(items(page, 'note')).toContainText(NOTE);
    await expect(items(page, 'note')).toContainText('— Ada');
    await expect(items(page, 'question')).toHaveCount(1);
    await expect(page.getByTestId('journal-scene')).toBeVisible();
  }
  await scrollToTop(a.page);
  await checkScreen(a.page, 'journal-alps');

  // ---- Halt 3: ein Rätsel und eine Frage – nur die Frage kommt ins Tagebuch.
  await play(a, b);
  await play(a, b);
  await openJournal(b.page);
  await expect(journal(b.page)).toHaveAttribute('data-stop', PROVENCE.id);
  await b.page.getByTestId('journal-prev').click();
  await expect(journal(b.page)).toHaveAttribute('data-stop', TUSCANY.id);
  await expect(items(b.page)).toHaveCount(1);
  await expect(items(b.page, 'question')).toHaveCount(1);
  await expect(b.page.getByTestId('journal-scene')).toBeVisible();

  // ---- Halt 4: eine Aufgabe im echten Leben und ein Rätsel – beide gehören nicht ins Tagebuch.
  await play(a, b);
  await play(a, b);
  await openJournal(b.page);
  await b.page.getByTestId('journal-prev').click();
  await expect(journal(b.page)).toHaveAttribute('data-stop', PROVENCE.id);
  await expect(b.page.getByText('Stop 4 of 12')).toBeVisible();
  await expect(items(b.page)).toHaveCount(0);
  await expect(b.page.getByTestId('journal-empty')).toBeVisible();
  await expect(b.page.getByTestId('journal-scene')).toBeVisible();

  // Fünf Halte erreicht, fünf Seiten zum Blättern – nicht eine mehr.
  for (const name of [TUSCANY.name, ALPS.name, HAMBURG.name]) {
    await b.page.getByTestId('journal-prev').click();
    await expect(b.page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(b.page.getByTestId('journal-prev')).toHaveCount(0);
  for (const name of [ALPS.name, TUSCANY.name, PROVENCE.name, stops[4]!.name]) {
    await b.page.getByTestId('journal-next').click();
    await expect(b.page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(b.page.getByTestId('journal-next')).toHaveCount(0);

  // ---- Zurück: mit "Back" und mit jedem Reiter schließt sich das Tagebuch.
  await b.page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(journal(b.page)).toHaveCount(0);
  await expect(b.page.getByTestId('journal-button')).toBeVisible();
  for (const tab of ['Today', 'Gifts', 'Home'] as const) {
    await openJournal(b.page);
    await b.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: tab }).click();
    await expect(journal(b.page)).toHaveCount(0);
  }
  // Auch der Reiter, auf dem man schon steht, führt aus dem Tagebuch heraus.
  await openJournal(b.page);
  await b.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Home' }).click();
  await expect(journal(b.page)).toHaveCount(0);

  // ---- Über einen erreichten Halt auf der Karte; ohne Netz stehen die Fotos aus dem Speicher des Geräts da.
  await openTabPastMilestone(a.page, 'Home');
  await a.page.getByRole('button', { name: `Open the journal: ${HAMBURG.name}` }).click();
  await expect(journal(a.page)).toHaveAttribute('data-stop', HAMBURG.id);
  await expect(items(a.page, 'photo').locator('[data-testid="photo"] img')).toHaveCount(2);
  await a.page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await a.context.setOffline(true);
  await a.page.reload();
  await openTabPastMilestone(a.page, 'Home');
  await a.page.getByRole('button', { name: `Open the journal: ${HAMBURG.name}` }).click();
  await expect(items(a.page, 'photo').locator('[data-testid="photo"] img')).toHaveCount(2);
  for (const size of await items(a.page, 'photo')
    .locator('[data-testid="photo"] img')
    .evaluateAll((list) => Promise.all((list as HTMLImageElement[]).map(async (img) => (await img.decode(), img.naturalWidth))))) {
    expect(size).toBeGreaterThan(0);
  }
  await a.context.setOffline(false);
});

test('Tagebuch auf dem schmalsten iPhone und im Querformat: Ränder, Tap-Ziele, Seiten nebeneinander', async ({ browser }) => {
  test.setTimeout(timeLimit(300_000));
  await mkdir('screenshots', { recursive: true });
  const { a, b } = await tripChapter(browser);
  // Ein Halt mit allem: Foto beider, eine Frage, die Szene; dazu ein zweiter Halt, damit es etwas zum Blättern gibt.
  await sendPhoto(a.page, 3, 'A long caption that wraps over a few lines on the narrowest phone, to see how the print behaves');
  await refresh(b.page);
  await sendPhoto(b.page, 4, 'Fish roll');
  await expect(b.page.getByTestId('shared')).toBeVisible();
  await refresh(a.page);
  await next(a, b);
  await answerEither(a.page, FIRST, FIRST);
  await refresh(b.page);
  await answerEither(b.page, SECOND, FIRST);
  await refresh(a.page);
  await next(a, b);
  await returnToApp(a.page);

  // 375 px breit.
  await a.page.setViewportSize({ width: 375, height: 812 });
  await openJournal(a.page);
  await a.page.getByTestId('journal-prev').click();
  await expect(journal(a.page)).toHaveAttribute('data-stop', HAMBURG.id);
  await scrollToTop(a.page);
  await checkScreen(a.page, 'journal-375-top');
  await a.page.getByTestId('journal-item').first().scrollIntoViewIfNeeded();
  await checkScreen(a.page, 'journal-375-photos');
  await scrollToEnd(a.page);
  await checkScreen(a.page, 'journal-375-end');
  expect(await scrollsSideways(a.page)).toBe(false);
  expect(await duplicateIds(a.page)).toEqual([]);

  // Querformat: die beiden Seiten liegen nebeneinander.
  await landscape(a.page);
  await openJournal(a.page);
  await a.page.getByTestId('journal-prev').click();
  const left = await a.page.getByTestId('postcard').boundingBox();
  const right = await a.page.getByTestId('journal-item').first().boundingBox();
  expect(left && right && left.x + left.width <= right.x, 'Postkarte links, Einträge rechts').toBe(true);
  expect(left && right && Math.abs(left.y - right.y) < 200, 'beide Seiten beginnen auf einer Höhe').toBe(true);
  await scrollToTop(a.page);
  await checkScreen(a.page, 'journal-landscape-top', SAFE_AREA_LANDSCAPE);
  await a.page.getByTestId('journal-item').first().scrollIntoViewIfNeeded();
  await checkScreen(a.page, 'journal-landscape-photos', SAFE_AREA_LANDSCAPE);
  await scrollToEnd(a.page);
  await checkScreen(a.page, 'journal-landscape-end', SAFE_AREA_LANDSCAPE);
  expect(await scrollsSideways(a.page)).toBe(false);
  expect(await duplicateIds(a.page)).toEqual([]);
});
