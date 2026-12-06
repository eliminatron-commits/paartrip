// Kapitelwechsel mit zwei Geräten – gegen den Build mit Testkapitel (dist-e2e/next) und den Worker, der es kennt
// (Projekt "webkit-chapters" in playwright.config.ts; nur Tests, nie veröffentlicht). Kapitel 2 ist abgeleitet
// aus Kapitel 1: zehn Aufgaben, Meilensteine bei 5 und 10, Titel "Test Chapter".
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Content } from '../shared/content-schema.ts';
import { dayKey, nextDay } from '../shared/time.ts';
import { closePhones, finishChapter, openTab, pair, type Phone, returnToApp, SAFE_AREA, setClock, taskCard } from './phones.ts';
import { checkScreen } from './screen-checks.ts';

test.afterEach(closePhones);

const content = JSON.parse(await readFile('generated-next/content.json', 'utf8')) as Content;
const [one, two] = content.chapters as [Content['chapters'][number], Content['chapters'][number]];
const firstTaskTwo = two.taskOrder[0]!;
/** Ein fester Gutschein aus Kapitel 1: der letzte, a schenkt b. */
const coupon = one.coupons.at(-1)!;
/** Ein Stück, das im Haus steht. */
const STANDING = 'svg[data-piece][data-spot]';

/** Zwei gekoppelte Geräte, Kapitel 1 auf dem Server ganz gespielt – noch am selben Tag. */
async function chapterOneDone(browser: Parameters<typeof pair>[0], options?: Parameters<typeof pair>[1]): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, options);
  await finishChapter(a);
  for (const { page } of [a, b]) {
    await returnToApp(page);
    await openTab(page, 'Today');
    await expect(page.getByTestId('today-progress')).toHaveText(`${one.tasks.length} of ${one.tasks.length} tasks done.`);
  }
  return { a, b };
}

/** Der Tag nach der letzten Aufgabe: Mittag UTC liegt in Berlin am selben Kalendertag. */
async function tomorrow(phones: Phone[]): Promise<void> {
  await setClock(phones, `${nextDay(dayKey(new Date().toISOString()))}T12:00:00Z`);
}

/** Wie ein Tippen auf "Refresh" in der Kopfleiste und Warten, bis der Abgleich durch ist. */
async function refresh(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-busy', 'true');
}

test('Kapitel 2 beginnt erst am Tag nach der letzten Aufgabe – am selben Tag bleibt Kapitel 1 stehen', async ({ browser }) => {
  const { a, b } = await chapterOneDone(browser);

  // Am selben Tag: Refresh ändert nichts, die nächste Aufgabe kommt morgen.
  for (const { page } of [a, b]) {
    await refresh(page);
    await expect(page.getByTestId('task-done')).toContainText('A new task arrives tomorrow.');
    await openTab(page, 'Home');
    await expect(page.getByText('Chapter 1', { exact: true })).toBeVisible();
    await expect(page.getByTestId('past-chapter')).toHaveCount(0);
    await openTab(page, 'Today');
  }

  // Am nächsten Tag: Kapitel 2 mit seiner ersten Aufgabe.
  await tomorrow([a, b]);
  for (const { page } of [a, b]) {
    await refresh(page);
    await openTab(page, 'Home');
    await expect(page.getByText('Chapter 2', { exact: true })).toBeVisible();
    await expect(page.getByText(two.title)).toBeVisible();
    await expect(page.getByTestId('past-chapter')).toHaveCount(1);
    await openTab(page, 'Today');
    await expect(taskCard(page)).toHaveAttribute('data-task', firstTaskTwo);
    await expect(page.getByTestId('today-progress')).toHaveText(`0 of ${two.tasks.length} tasks done.`);
  }
});

test('das alte Haus lässt sich ansehen: dieselben Stücke, nichts zum Umstellen, mit Rückweg', async ({ browser }) => {
  const { a, b } = await chapterOneDone(browser, { safeArea: SAFE_AREA });
  await openTab(a.page, 'Home');
  const before = await a.page.locator(STANDING).count();
  expect(before).toBeGreaterThan(0);

  await tomorrow([a, b]);
  await refresh(a.page);
  await openTab(a.page, 'Home');
  // Das neue Haus ist leer.
  await expect(a.page.getByText('Chapter 2', { exact: true })).toBeVisible();
  await expect(a.page.locator(STANDING)).toHaveCount(0);

  await a.page.getByTestId('past-chapter').filter({ hasText: one.title }).click();
  await expect(a.page.getByRole('heading', { level: 2 }).filter({ hasText: one.title })).toBeVisible();
  await expect(a.page.locator(STANDING)).toHaveCount(before);
  // Es gibt nur das alte Haus, nie zwei zugleich.
  await expect(a.page.getByTestId('past-chapter')).toHaveCount(0);

  // Ein Stück antippen: Name ja, "Move" nein.
  await a.page.locator('button.piece[data-spot]').first().click();
  const bar = a.page.getByTestId('piece-bar');
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Move' })).toHaveCount(0);
  await bar.getByRole('button', { name: 'Done' }).click();

  // Sichtprüfung: nichts in den Rändern, Tap-Ziele groß genug.
  await a.page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await checkScreen(a.page, 'chapter-past-house');

  await a.page.getByRole('button', { name: 'Back' }).click();
  await expect(a.page.getByText('Chapter 2', { exact: true })).toBeVisible();
  await expect(a.page.getByTestId('past-chapter')).toHaveCount(1);
  await expect(a.page.locator(STANDING)).toHaveCount(0);
});

test('ein fester Gutschein aus Kapitel 1 lässt sich nach dem Wechsel noch einlösen', async ({ browser }) => {
  const { a, b } = await chapterOneDone(browser);
  await tomorrow([a, b]);
  for (const { page } of [a, b]) await refresh(page);

  const giftOn = (page: Page) => page.locator('[data-testid="gift"][data-kind="fixed"]').filter({ hasText: coupon.text });
  const receiver = coupon.to === 'a' ? a : b;
  const giver = coupon.to === 'a' ? b : a;

  await openTab(receiver.page, 'Gifts');
  const mine = giftOn(receiver.page);
  await expect(mine).toHaveAttribute('data-state', 'unlocked');
  await mine.getByRole('button', { name: 'Redeem' }).click();
  await expect(mine).toContainText("You asked to redeem it.");

  await openTab(giver.page, 'Gifts');
  await refresh(giver.page);
  const given = giftOn(giver.page);
  await expect(given).toContainText('would like to redeem this.');
  await given.getByRole('button', { name: 'Done – mark as redeemed' }).click();
  await expect(given).toHaveAttribute('data-state', 'redeemed');

  await refresh(receiver.page);
  await expect(mine).toHaveAttribute('data-state', 'redeemed');
  await expect(mine.getByRole('button')).toHaveCount(0);
});
