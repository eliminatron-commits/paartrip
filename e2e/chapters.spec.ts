// Kapitelwechsel mit zwei Geräten – gegen den Build mit Testkapitel (dist-e2e/next) und den Worker, der es kennt
// (Projekt "webkit-chapters" in playwright.config.ts; nur Tests, nie veröffentlicht). Auf die echten Kapitel (content/)
// folgt ein Testkapitel, abgeleitet aus Kapitel 1: zehn Aufgaben, Meilensteine bei 5 und 10, Titel "Test Chapter".
// Es wird über sein Präfix gefunden (e2e/test-chapters.ts), nie über seine Nummer; jedes Kapitel davor spielt der
// Test über die Hilfsroute finish-chapter ab.
import { expect, type Page, test } from '@playwright/test';
import { closePhones, daysLater, finishChapters, openTab, pair, type Phone, refresh, returnToApp, SAFE_AREA, taskCard } from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

const { real, house } = testChapters();
/** Das erste echte Kapitel (ein Haus) und das letzte – nach ihm beginnt das Testkapitel. */
const one = real[0]!;
const last = real.at(-1)!;
const firstTaskOfTest = house.taskOrder[0]!;
/** Ein fester Gutschein aus dem ersten echten Kapitel: der letzte, a schenkt b. */
const coupon = one.coupons.at(-1)!;
/** Ein Stück, das im Haus steht. */
const STANDING = 'svg[data-piece][data-spot]';

/**
 * Zwei gekoppelte Geräte, alle echten Kapitel auf dem Server ganz gespielt (je eines pro Tag) – das letzte noch am selben
 * Tag. `afterEach` sieht jedes Kapitel gleich nach seinem Ende.
 */
async function realChaptersDone(
  browser: Parameters<typeof pair>[0],
  options?: Parameters<typeof pair>[1],
  afterEach?: (index: number, a: Phone) => Promise<void>,
): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, options);
  await finishChapters(a, b, real.length, async (index) => {
    await openTab(a.page, 'Today');
    const done = real[index]!.tasks.length;
    await expect(a.page.getByTestId('today-progress')).toHaveText(`${done} of ${done} tasks done.`);
    await afterEach?.(index, a);
  });
  for (const { page } of [a, b]) {
    await returnToApp(page);
    await openTab(page, 'Today');
    await expect(page.getByTestId('today-progress')).toHaveText(`${last.tasks.length} of ${last.tasks.length} tasks done.`);
  }
  return { a, b };
}

test('das Testkapitel beginnt erst am Tag nach der letzten Aufgabe – am selben Tag bleibt das letzte echte Kapitel stehen', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await realChaptersDone(browser);

  // Am selben Tag: Refresh ändert nichts, die nächste Aufgabe kommt morgen.
  for (const { page } of [a, b]) {
    await refresh(page);
    await expect(page.getByTestId('task-done')).toContainText('A new task arrives tomorrow.');
    await openTab(page, 'Home');
    await expect(page.getByText(`Chapter ${last.number}`, { exact: true })).toBeVisible();
    // Besuchen lassen sich nur die früheren Kapitel, nicht das laufende.
    await expect(page.getByTestId('past-chapter')).toHaveCount(real.length - 1);
    await openTab(page, 'Today');
  }

  // Am nächsten Tag: das Testkapitel mit seiner ersten Aufgabe.
  await daysLater([a, b], real.length);
  for (const { page } of [a, b]) {
    await refresh(page);
    await openTab(page, 'Home');
    await expect(page.getByText(`Chapter ${house.number}`, { exact: true })).toBeVisible();
    await expect(page.getByText(house.title)).toBeVisible();
    await expect(page.getByTestId('past-chapter')).toHaveCount(real.length);
    await openTab(page, 'Today');
    await expect(taskCard(page)).toHaveAttribute('data-task', firstTaskOfTest);
    await expect(page.getByTestId('today-progress')).toHaveText(`0 of ${house.tasks.length} tasks done.`);
  }
});

test('ein altes Kapitel lässt sich ansehen: dieselben Stücke, nichts zum Umstellen, mit Rückweg – jedes echte Kapitel', async ({ browser }) => {
  // Jedes echte Kapitel wird ganz gespielt (das zweite ist eine Reise mit 60 Aufgaben).
  test.setTimeout(timeLimit(180_000));
  // Wie viele Stücke am Ende eines Kapitels stehen: Das alte Kapitel muss danach dasselbe zeigen.
  const standing: number[] = [];
  const { a, b } = await realChaptersDone(browser, { safeArea: SAFE_AREA }, async (index, phone) => {
    await openTab(phone.page, 'Home');
    await expect(phone.page.locator(STANDING).first()).toBeVisible();
    standing[index] = await phone.page.locator(STANDING).count();
    expect(standing[index], `Stücke am Ende von ${real[index]!.title}`).toBeGreaterThan(0);
  });

  await daysLater([a, b], real.length);
  await refresh(a.page);
  await openTab(a.page, 'Home');
  // Das neue Haus ist leer.
  await expect(a.page.getByText(`Chapter ${house.number}`, { exact: true })).toBeVisible();
  await expect(a.page.locator(STANDING)).toHaveCount(0);

  for (const [index, earlier] of real.entries()) {
    await a.page.getByTestId('past-chapter').filter({ hasText: earlier.title }).click();
    await expect(a.page.getByRole('heading', { level: 2 }).filter({ hasText: earlier.title })).toBeVisible();
    await expect(a.page.locator(STANDING)).toHaveCount(standing[index]!);
    // Es gibt nur das alte Kapitel, nie zwei zugleich.
    await expect(a.page.getByTestId('past-chapter')).toHaveCount(0);

    // Ein Stück antippen: Name ja, "Move" nein.
    const piece = a.page.locator('button.piece[data-spot]').first();
    await piece.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await piece.click();
    const bar = a.page.getByTestId('piece-bar');
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Move' })).toHaveCount(0);
    await bar.getByRole('button', { name: 'Done' }).click();

    // Sichtprüfung: nichts in den Rändern, Tap-Ziele groß genug.
    await a.page.locator('main').evaluate((main) => main.scrollTo(0, 0));
    await checkScreen(a.page, `chapter-past-${earlier.kind}-${index + 1}`);

    await a.page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(a.page.getByText(`Chapter ${house.number}`, { exact: true })).toBeVisible();
    await expect(a.page.getByTestId('past-chapter')).toHaveCount(real.length);
    await expect(a.page.locator(STANDING)).toHaveCount(0);
  }
});

test('ein fester Gutschein aus dem ersten Kapitel lässt sich nach dem Wechsel noch einlösen', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await realChaptersDone(browser);
  await daysLater([a, b], real.length);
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
