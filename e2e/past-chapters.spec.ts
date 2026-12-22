// Kapitel 1 und 2 bleiben anschaubar wie bisher (feste Bedingung des Nutzers, 2026-12-22): das Haus, der Campingbus, die Karte,
// alle zwölf Seiten des Reisetagebuchs mit Fotos, Notizen, Fragen und Szenen, die Erinnerungsstücke und die Gutscheine.
//
// Zwei Telefone (Projekt "webkit-chapters") bekommen den Stand eines ausgedachten Paars, das beide Kapitel gespielt hat
// (shared/fixtures/house-before-chapter3.json, Hilfsroute load-house). Verglichen wird mit e2e/frozen/: Diese Dateien
// entstanden mit der Oberfläche, die am 2026-12-22 auf den iPhones war (Commit 8364653), nicht mit einer späteren.
// Das Kapitel danach ist das nächste, das die Inhalte kennen – heute das Testkapitel, später das echte Kapitel 3; an ihm
// hängt hier nichts.
import { mkdir, readFile } from 'node:fs/promises';
import { type Browser, expect, type Locator, type Page, test } from '@playwright/test';
import { type Chapter, type Content, isTrip } from '../shared/content-schema.ts';
import type { HouseState, KnowMeAnswer, Slot } from '../shared/model.ts';
import { expectSameLook, expectSameScreen } from './frozen.ts';
import { closePhones, closeSettings, openTab, pair, type Phone, type PhoneOptions, refresh, SAFE_AREA, setClock, syncStatus, testRoute } from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { timeLimit } from './time-limit.ts';

test.beforeAll(() => mkdir('screenshots', { recursive: true }));
test.afterEach(closePhones);
// Jeder Test hat sein eigenes Paar: Sie laufen nebeneinander.
test.describe.configure({ mode: 'parallel', timeout: timeLimit(120_000) });

type Saved = { now: string; state: HouseState };
const { running, ended } = JSON.parse(await readFile('shared/fixtures/house-before-chapter3.json', 'utf8')) as { running: Saved; ended: Saved };
const chapters = (JSON.parse(await readFile('generated/content.json', 'utf8')) as Content).chapters;
const house = chapters[0]!;
const trip = chapters[1]!;
if (house.kind !== 'house' || !isTrip(trip)) throw new Error('Kapitel 1 ist ein Haus, Kapitel 2 eine Reise');
const stops = trip.route.stops;
/** Der Tag nach der letzten Aufgabe der Reise: Mit dem ersten Abgleich beginnt das dritte Kapitel. */
const NEXT_DAY = '2026-11-01T12:00:00.000Z';
const FURTHER_ALONG = 'This house is further along than this version of the app. Please update it in the settings.';

// ---------------------------------------------------------------- Handgriffe

/** Mira (a) und Tom (b) mit dem gespeicherten Stand, noch in der Reise. Ohne Bewegung: Verglichen werden fertige Bildschirme. */
async function savedHouse(browser: Browser, which: 'running' | 'ended', options: PhoneOptions = {}): Promise<{ a: Phone; b: Phone }> {
  const saved = which === 'running' ? running : ended;
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA, now: saved.now, ...options });
  await testRoute(a, 'load-house', `&which=${which}`);
  for (const { page } of [a, b]) {
    await refresh(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTab(page, 'Home');
  }
  await expect(a.page.getByTestId('house-names')).toHaveText('Mira & Tom');
  await expect(b.page.getByTestId('house-names')).toHaveText('Tom & Mira');
  return { a, b };
}

/** Am Tag danach: Das dritte Kapitel läuft. */
async function startThird(phones: Phone[]): Promise<void> {
  await setClock(phones, NEXT_DAY);
  for (const { page } of phones) {
    await refresh(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTab(page, 'Home');
    await expect(page.getByTestId('past-chapter')).toHaveCount(2);
  }
}

/** Öffnet von Home aus ein abgeschlossenes Kapitel. */
async function visit(page: Page, chapter: Chapter): Promise<void> {
  await openTab(page, 'Home');
  await page.getByTestId('past-chapter').filter({ hasText: chapter.title }).click();
  await expect(page.getByTestId('past-progress')).toHaveText(new RegExp(`^${chapter.tasks.length} tasks together · `));
}

const journal = (page: Page): Locator => page.getByTestId('journal');

/** Wartet, bis jedes Foto auf der Seite wirklich gezeichnet ist. */
async function photosShown(page: Page): Promise<number> {
  const frames = page.getByTestId('photo');
  const count = await frames.count();
  await expect(frames.locator('img')).toHaveCount(count);
  const widths = await frames.locator('img').evaluateAll((list) => Promise.all((list as HTMLImageElement[]).map(async (img) => (await img.decode(), img.naturalWidth))));
  expect(widths.every((width) => width > 0)).toBe(true);
  return count;
}

/** Blättert das Tagebuch der Reise durch (alle Seiten oder `from` bis vor `to`) und ruft auf jeder `check`. */
async function readJournal(page: Page, check: (stop: (typeof stops)[number], index: number) => Promise<void>, from = 0, to = stops.length): Promise<void> {
  await visit(page, trip);
  await page.getByRole('button', { name: `Open the journal: ${stops[from]!.name}` }).click();
  for (let index = from; index < to; index++) {
    await expect(journal(page)).toHaveAttribute('data-stop', stops[index]!.id);
    await check(stops[index]!, index);
    if (index + 1 < to) await page.getByTestId('journal-next').click();
  }
  await expect(page.getByTestId('journal-next')).toHaveCount(to === stops.length ? 0 : 1);
}

/** Von wem die Fotos dieses Stands sind, eines je Eintrag. */
const photosIn = (state: HouseState): string[] => state.done.flatMap((d) => (d.progress.type === 'share' ? Object.entries(d.progress.entries).flatMap(([slot, entry]) => (entry?.photo ? [slot] : [])) : []));

/** Wie viele Fotos in der Datenbank auf dem Telefon liegen (src/lib/photo-store.ts). */
const storedPhotos = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      new Promise<number>((done, failed) => {
        const request = indexedDB.open('paartrip-photos');
        request.onerror = () => failed(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const [store] = db.objectStoreNames;
          const count = store ? db.transaction(store).objectStore(store).count() : null;
          if (!count) return (db.close(), done(0));
          count.onsuccess = () => (db.close(), done(count.result));
          count.onerror = () => failed(count.error);
        };
      }),
  );

const journalFile = (index: number, stop: { id: string }): string => `journal-${String(index + 1).padStart(2, '0')}-${stop.id}`;

/** Der sichtbare Text jeder Gutschein-Karte. */
async function giftCards(page: Page): Promise<string[]> {
  await openTab(page, 'Gifts');
  await expect(page.getByTestId('gift').first()).toBeVisible();
  return (await page.getByTestId('gift').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
}

/** Alles, was die Seite an Fehlern meldet. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

/** So steht eine Antwort in der App. Bewusst hier noch einmal hingeschrieben: Der Test soll nicht mit der App zusammen irren. */
function answerIn(chapter: Chapter, taskId: string, answer: KnowMeAnswer): string {
  const task = chapter.tasks.find((t) => t.id === taskId);
  if (task?.type !== 'knowme') throw new Error(`${taskId} ist keine Frage`);
  if (answer.kind === 'text') return answer.text;
  if (answer.kind === 'choice' && task.answer.kind === 'choice') return task.answer.options[answer.option]!;
  throw new Error(`Antwortart ${answer.kind} kommt in Kapitel ${chapter.number} nicht vor`);
}

// ---------------------------------------------------------------- Eingefroren

test('während der Reise: Home mit Karte und Bus und das alte Haus sehen aus wie bisher', async ({ browser }) => {
  const { a } = await savedHouse(browser, 'running');
  await expectSameScreen(a.page, 'home-trip');
  await expectSameLook(a.page, 'home-trip');
  await visit(a.page, house);
  await expectSameScreen(a.page, 'house');
  await expectSameLook(a.page, 'house');
});

test('im dritten Kapitel: Haus, Bus und Karte sehen aus wie bisher, auf beiden Telefonen', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  await startThird([a, b]);
  for (const { page } of [a, b]) {
    await visit(page, house);
    await expectSameScreen(page, 'house');
    await expectSameLook(page, 'house');
    await visit(page, trip);
    await expectSameScreen(page, 'camper');
    await expectSameLook(page, 'camper');
    // Der Bus ist breiter als der Bildschirm: die andere Hälfte.
    await page.getByTestId('bus-pan').evaluate((pan) => pan.scrollTo({ left: pan.scrollWidth, behavior: 'instant' }));
    await expect(page.getByRole('button', { name: 'Scroll the bus right' })).toHaveCount(0);
    await expectSameLook(page, 'camper-right');
  }
});

// In zwei Hälften, die nebeneinander laufen: Die Bilder in voller Länge brauchen ihre Zeit.
const half = Math.ceil(stops.length / 2);
for (const [from, to] of [[0, half], [half, stops.length]] as const) {
  test(`im dritten Kapitel: Seite ${from + 1} bis ${to} des Reisetagebuchs sehen aus wie bisher`, async ({ browser }) => {
    const { a, b } = await savedHouse(browser, 'ended');
    await startThird([a, b]);
    const check = async (stop: (typeof stops)[number], index: number) => {
      await photosShown(a.page);
      await expect(a.page.getByTestId('journal-scene')).toBeVisible();
      await expectSameScreen(a.page, journalFile(index, stop));
      await expectSameLook(a.page, journalFile(index, stop));
    };
    await readJournal(a.page, check, from, to);
  });
}

test('im dritten Kapitel: Tom liest dieselben zwölf Seiten mit den Fotos von beiden – nur wessen Antwort zuerst steht, hängt vom Leser ab', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  await startThird([a, b]);
  let photos = 0;
  await readJournal(b.page, async (stop, index) => {
    photos += await photosShown(b.page);
    await expectSameScreen(b.page, `${journalFile(index, stop)}-tom`);
  });
  // Beide haben fotografiert, und jedes Foto aus dem Stand ist auf einer Seite zu sehen.
  const sent = photosIn(ended.state);
  expect(new Set(sent)).toEqual(new Set(['a', 'b']));
  expect(photos).toBe(sent.length);
});

test('im dritten Kapitel ohne Netz, App neu gestartet: Tagebuch mit Fotos, Haus und Bus kommen vom Gerät, Zeichen für Zeichen dieselben', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  await startThird([a, b]);
  // Die Fotos lädt die App beim Abgleich, nicht erst beim Aufschlagen: Es genügt, dass sie auf dem Gerät angekommen sind.
  await expect.poll(() => storedPhotos(a.page)).toBe(photosIn(ended.state).length);
  await a.page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await a.context.setOffline(true);
  await a.page.reload();
  await readJournal(a.page, async (stop, index) => {
    await photosShown(a.page);
    await expectSameScreen(a.page, journalFile(index, stop));
  });
  await visit(a.page, house);
  await expectSameScreen(a.page, 'house');
  await visit(a.page, trip);
  await expectSameScreen(a.page, 'camper');
  await a.context.setOffline(false);
});

test('die Gutscheine beider Kapitel sehen aus wie bisher und stehen im dritten Kapitel alle noch da', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  const before = new Map<Phone, string[]>();
  for (const [phone, name] of [[a, 'gifts-mira'], [b, 'gifts-tom']] as const) {
    before.set(phone, await giftCards(phone.page));
    expect(before.get(phone)).toHaveLength(ended.state.coupons.length);
    await expectSameScreen(phone.page, name);
    await expectSameLook(phone.page, name);
  }
  await startThird([a, b]);
  for (const phone of [a, b]) {
    const after = await giftCards(phone.page);
    // Dazu kommen dürfen nur die des neuen Kapitels.
    for (const card of before.get(phone)!) expect(after, card).toContain(card);
  }
});

// ---------------------------------------------------------------- Weiter benutzbar

test('Erinnerungsstücke im alten Haus: Jeder Rahmen zeigt nach zwei Kapiteln noch seine Frage und beide Antworten', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  await startThird([a, b]);
  await visit(a.page, house);
  const questions = ended.state.past[0]!.done.filter((d) => d.progress.type === 'knowme');
  const frames = a.page.getByTestId('memory');
  await expect(frames).toHaveCount(questions.length);
  for (const { taskId, progress } of questions) {
    if (progress.type !== 'knowme') continue;
    const task = house.tasks.find((t) => t.id === taskId);
    if (task?.type !== 'knowme') throw new Error(taskId);
    await a.page.getByRole('button', { name: `Memory: ${task.question}`, exact: true }).click();
    const sheet = a.page.getByRole('dialog');
    await expect(sheet).toContainText(task.question.replace(/ …$/, ''));
    for (const [slot, name] of [['a', 'Mira'], ['b', 'Tom']] as [Slot, string][]) {
      await expect(sheet.locator('dl > div', { has: a.page.locator('dt', { hasText: new RegExp(`^${name}$`) }) }).locator('dd')).toHaveText(answerIn(house, taskId, progress.submissions[slot]!.own));
      await expect(sheet.getByText(`${name} guessed it right.`)).toHaveCount(progress.hearts.includes(slot) ? 1 : 0);
    }
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toHaveCount(0);
  }
});

test('im dritten Kapitel über die Oberfläche: einen Gutschein aus Kapitel 1 einlösen und über einen alten Tipp entscheiden', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended');
  await startThird([a, b]);

  // Tom löst einen festen Gutschein aus dem Haus ein, Mira bestätigt.
  const open = ended.state.coupons.find((c) => c.chapter === 1 && c.kind === 'fixed' && c.state === 'unlocked' && c.redeemRequestedAt === null)!;
  const text = house.coupons.find((c) => c.id === open.id)!.text;
  const card = (page: Page) => page.getByTestId('gift').filter({ hasText: text });
  await openTab(b.page, 'Gifts');
  await card(b.page).getByRole('button', { name: 'Redeem', exact: true }).click();
  await expect(card(b.page)).toContainText("Now Mira says when it's done.");
  await refresh(a.page);
  await openTab(a.page, 'Gifts');
  await card(a.page).getByRole('button', { name: 'Done – mark as redeemed' }).click();
  await expect(card(a.page)).toHaveAttribute('data-state', 'redeemed');
  await refresh(b.page);
  await expect(card(b.page)).toHaveAttribute('data-state', 'redeemed');

  // Auf Today wartet je Kapitel noch eine frei getippte Antwort auf ihre Entscheidung.
  await openTab(a.page, 'Today');
  for (const [record, chapter] of [[ended.state.past[0]!, house], [ended.state, trip]] as const) {
    const undecided = record.done.filter((d) => {
      const task = chapter.tasks.find((t) => t.id === d.taskId);
      return d.progress.type === 'knowme' && d.progress.judged.length === 0 && task?.type === 'knowme' && (task.answer.kind === 'text' || task.answer.kind === 'sentence');
    });
    expect(undecided).toHaveLength(1);
    const reveal = a.page.locator(`[data-testid="reveal"][data-task="${undecided[0]!.taskId}"]`);
    await reveal.getByRole('button', { name: 'Yes, that counts' }).click();
    await expect(reveal).toHaveCount(0);
  }
  await expect(syncStatus(a.page)).toHaveText('Up to date.');
});

// ---------------------------------------------------------------- Die App kennt das neue Kapitel noch nicht

test('ohne Update im dritten Kapitel: Haus, Bus, Tagebuch und Gutscheine bleiben da, daneben steht der Hinweis', async ({ browser }) => {
  const { a, b } = await savedHouse(browser, 'ended', { build: 'known' });
  const errors = { a: watchErrors(a.page), b: watchErrors(b.page) };
  const before = await giftCards(a.page);
  await startThird([a, b]);

  // Home: die Namen, die beiden Türen, der Hinweis – und der Weg in die Einstellungen, wo das Update wartet.
  const { page } = a;
  await expect(page.getByTestId('house-names')).toHaveText('Mira & Tom');
  await expect(page.getByText(FURTHER_ALONG)).toBeVisible();
  await checkScreen(page, 'further-along-home');
  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByTestId('version-line')).toBeVisible();
  await closeSettings(page);

  // Haus, Bus und jede Seite des Tagebuchs: dieselben eingefrorenen Bildschirme wie mit der neuen App.
  await visit(page, house);
  await expectSameScreen(page, 'house');
  await visit(page, trip);
  await expectSameScreen(page, 'camper');
  await readJournal(page, async (stop, index) => {
    await photosShown(page);
    await expectSameScreen(page, journalFile(index, stop));
  });

  // Gutscheine: alle da, einlösen geht; nur Hinterlegen wartet auf das Update.
  const after = await giftCards(page);
  for (const card of before) expect(after, card).toContain(card);
  await expect(page.getByText(FURTHER_ALONG)).toBeVisible();
  await expect(page.getByLabel('Your promise')).toHaveCount(0);
  await page.getByText(FURTHER_ALONG).scrollIntoViewIfNeeded();
  await checkScreen(page, 'further-along-gifts');
  await openTab(b.page, 'Gifts');
  const redeem = b.page.getByRole('button', { name: 'Redeem', exact: true });
  const left = await redeem.count();
  expect(left).toBeGreaterThan(0);
  await redeem.first().click();
  await expect(redeem).toHaveCount(left - 1);
  await expect(syncStatus(b.page)).toHaveText('Up to date.');

  await openTab(page, 'Today');
  await expect(page.getByText(FURTHER_ALONG)).toBeVisible();
  await expect(page.getByTestId('task')).toHaveCount(0);
  await checkScreen(page, 'further-along-today');
  expect(errors.a, 'Fehler auf dem Telefon von Mira').toEqual([]);
  expect(errors.b, 'Fehler auf dem Telefon von Tom').toEqual([]);
});
