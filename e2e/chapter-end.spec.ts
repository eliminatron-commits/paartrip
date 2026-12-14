// Das Ende der echten Kapitel mit den echten Inhalten (Produktions-Build, Projekt "webkit-iphone"): Es gibt Kapitel 1
// (Haus) und Kapitel 2 (Reise, kein Folgekapitel).
// - Bis zur 30. Aufgabe von Kapitel 1 zeigt die App nichts aus Kapitel 2.
// - Am Tag der 30. Aufgabe sagt Today "A new task arrives tomorrow" (es kommt ja noch ein Kapitel), Home und Gifts
//   zeigen nichts von der Reise; am Folgetag beginnt Kapitel 2 mit seinem Auftakt und seiner ersten Aufgabe in Hamburg.
// - Am Ende von Kapitel 2 bleibt alles still (P7-02, jetzt für das letzte Kapitel): dieselbe Meldung wie zuvor,
//   nichts zu tun, Hinterlegen geschlossen, kein Hinweis auf ein weiteres Kapitel.
// Der Wechsel zu einem Testkapitel steht in e2e/chapters.spec.ts (eigener Build).
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { type Content, isTrip } from '../shared/content-schema.ts';
import { closePhones, daysLater, finishChapter, finishChapters, openingScene, openTab, openTask, pair, passOpening, refresh, returnToApp, taskCard } from './phones.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

const content = JSON.parse(await readFile('generated/content.json', 'utf8')) as Content;
const one = content.chapters.find((chapter) => chapter.number === 1)!;
const trip = content.chapters.find((chapter) => chapter.number === 2)!;
if (!isTrip(trip)) throw new Error('Kapitel 2 ist keine Reise');
if (content.chapters.length !== 2) throw new Error('Der Produktions-Build hat nicht genau zwei Kapitel');
const stops = trip.route.stops;
const first = stops[0]!;

/** Was nur zu Kapitel 2 gehört: Titel, Zweitname und feste Gutscheine – nichts davon steht in Kapitel 1. */
const ofTrip = [trip.title, trip.titleVi, ...trip.coupons.map((coupon) => coupon.text), ...stops.map((stop) => stop.name)].filter((text) => !JSON.stringify(one).includes(text));
/** Bildteile der Reise auf Home. */
const TRIP_PARTS = ['trip-map', 'journal-button', 'postcard-hint', 'bus', 'bus-pan'];

/** Home, Today und Gifts von Kapitel 1: nichts aus Kapitel 2, kein Hinweis auf ein weiteres Kapitel, keine Reise. */
async function nothingOfTheTrip(page: Page, where: string): Promise<void> {
  await expect(openingScene(page), `${where}: Auftakt`).toHaveCount(0);
  await openTab(page, 'Home');
  await expect(page.getByTestId('house-names')).toBeVisible();
  await expect(page.getByTestId('past-chapter'), `${where}: Home`).toHaveCount(0);
  await expect(page.locator('.eyebrow', { hasText: /^Chapter / }), `${where}: Home`).toHaveText('Chapter 1');
  for (const part of TRIP_PARTS) await expect(page.getByTestId(part), `${where}: ${part} auf Home`).toHaveCount(0);
  await openTab(page, 'Gifts');
  await expect(page.getByRole('heading', { name: 'Gifts', level: 2 })).toBeVisible();
  for (const tab of ['Today', 'Home', 'Gifts'] as const) {
    await openTab(page, tab);
    const text = await page.locator('main').innerText();
    expect(text, `${where}: ${tab}`).not.toMatch(/chapter 2|next chapter/i);
    for (const name of ofTrip) expect(text, `${where}: ${tab} nennt "${name}"`).not.toContain(name);
  }
}

test('bis zur 30. Aufgabe von Kapitel 1 zeigt die App nichts aus Kapitel 2', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await pair(browser, { keepOpening: true });
  for (const { page } of [a, b]) await nothingOfTheTrip(page, 'am Anfang');

  // Die 30. Aufgabe ist die laufende, noch offene: alles davor ist gespielt, die Meilensteine sind gesehen.
  await openTask([a, b], one.taskOrder.at(-1)!);
  for (const { page } of [a, b]) await nothingOfTheTrip(page, 'vor der 30. Aufgabe');
});

test('am Tag der 30. Aufgabe: "A new task arrives tomorrow", nichts von der Reise; am Folgetag beginnt Kapitel 2 in Hamburg', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await pair(browser, { keepOpening: true });
  await finishChapter(a);

  const today = async (when: string) => {
    for (const { page } of [a, b]) {
      await returnToApp(page);
      await openTab(page, 'Today');
      const done = page.getByTestId('task-done');
      await expect(done, when).toContainText('A new task arrives tomorrow.');
      await expect(done, when).not.toContainText('That was the last one');
      await expect(page.getByTestId('today-progress'), when).toHaveText(`${one.tasks.length} of ${one.tasks.length} tasks done.`);
      await nothingOfTheTrip(page, when);
      // Alle Geschenke des Kapitels sind aufgemacht: nichts mehr zu hinterlegen.
      await openTab(page, 'Gifts');
      await expect(page.getByTestId('deposit-closed'), when).toHaveText('Every gift of this chapter has been unwrapped.');
    }
  };
  await today('am Tag der 30. Aufgabe');
  // Abgleichen ändert nichts, solange es derselbe Tag ist.
  for (const { page } of [a, b]) await refresh(page);
  await today('nach dem Abgleich');

  // Am Folgetag (Mittag UTC liegt in Berlin am selben Kalendertag): Kapitel 2 mit seiner ersten Aufgabe, in Hamburg.
  await daysLater([a, b], 1);
  for (const { page } of [a, b]) {
    await refresh(page);
    await passOpening(page);
    await openTab(page, 'Today');
    await expect(taskCard(page)).toHaveAttribute('data-task', trip.taskOrder[0]!);
    await expect(page.getByTestId('today-progress')).toHaveText(`0 of ${trip.tasks.length} tasks done.`);
    await openTab(page, 'Home');
    await expect(page.locator('.eyebrow', { hasText: /^Chapter / })).toHaveText('Chapter 2');
    await expect(page.getByTestId('trip-map')).toBeVisible();
    await expect(page.getByTestId('progress')).toContainText(`Stop 1 of ${stops.length} · ${first.name}`);
    await expect(page.getByTestId('postcard-hint')).toHaveText(`A postcard from ${first.name}`);
    // Kapitel 1 ist jetzt ein altes Haus zum Besuchen.
    await expect(page.getByTestId('past-chapter')).toHaveCount(1);
  }
});

test('am Ende von Kapitel 2 bleibt es still, auch am Tag danach: "That was the last one", Hinterlegen geschlossen, kein Hinweis auf ein weiteres Kapitel', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await pair(browser, { keepOpening: true });
  // Kapitel 1 und 2 auf dem Server ganz gespielt (je ein Tag); das Ende von Kapitel 2 liegt am Tag der gestellten Uhr.
  await finishChapters(a, b, 2);

  const hints = /next chapter|chapter 3/i;
  const quiet = async (when: string) => {
    for (const { page } of [a, b]) {
      await returnToApp(page);
      await openTab(page, 'Today');
      const done = page.getByTestId('task-done');
      await expect(done, when).toContainText('That was the last one');
      await expect(done, when).toContainText('You finished every task of this chapter together.');
      await expect(done, when).not.toContainText('A new task arrives tomorrow');
      await expect(page.getByText(hints), `${when}: Today`).toHaveCount(0);
      await openTab(page, 'Home');
      await expect(page.getByTestId('house-names')).toBeVisible();
      await expect(page.locator('.eyebrow', { hasText: /^Chapter / })).toHaveText('Chapter 2');
      // Die Reise liegt vor uns wie immer, davor liegt Kapitel 1; auf ein weiteres deutet nichts.
      await expect(page.getByTestId('trip-map')).toBeVisible();
      await expect(page.getByTestId('past-chapter'), `${when}: Home`).toHaveCount(1);
      await expect(page.getByText(hints), `${when}: Home`).toHaveCount(0);
      await openTab(page, 'Gifts');
      await expect(page.getByRole('heading', { name: 'Gifts', level: 2 })).toBeVisible();
      await expect(page.getByTestId('deposit-closed'), when).toHaveText('Every gift of this chapter has been unwrapped.');
      await expect(page.getByText(hints), `${when}: Gifts`).toHaveCount(0);
      // B hat den Auftakt nie gesehen; am Ende der Reise kommt er nicht mehr.
      await expect(openingScene(page), `${when}: Auftakt`).toHaveCount(0);
    }
  };

  await quiet('am selben Tag');
  // Der Tag danach (Mittag UTC liegt in Berlin am selben Kalendertag): Der Abgleich ändert nichts.
  await daysLater([a, b], 2);
  await quiet('am Tag danach');
});
