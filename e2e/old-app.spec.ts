// Die alte App neben dem neuen Worker (Projekt "webkit-old-app", eigener Build und eigener Worker): So ist es auf den
// iPhones direkt nach dem Hochladen – der Worker liefert das letzte Kapitel schon, die App kennt es noch nicht, bis jemand
// auf "Update" tippt. Der Build `old` ist das Bündel ohne sein letztes Kapitel, `current` das ganze (e2e/build-versions.ts);
// die Kapitelgrenzen kommen aus den Inhalten.
// - Bis zum Wechsel läuft das vorletzte Kapitel unverändert.
// - Danach zeigt die alte App einen Hinweis statt der Aufgabe, ohne Fehler, und Reiter und Einstellungen bleiben bedienbar.
//   Die Kapitel davor und die Gutscheine bleiben erreichbar; dass sie dort aussehen wie immer, belegt e2e/past-chapters.spec.ts.
// - Nach "Update" steht das Telefon ohne neues Koppeln im letzten Kapitel und sieht erst dessen Auftakt; was der schon
//   aktualisierte Partner tat, ist da.
// - Eine Aktion, die in der alten App noch in der Warteschlange lag, hält nichts auf.
import { mkdir, readFile } from 'node:fs/promises';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { type Content, isTrip } from '../shared/content-schema.ts';
import {
  closePhones,
  closeSettings,
  daysLater,
  finishChapters,
  localApi,
  openingScene,
  openSettings,
  openTab,
  pair,
  passMilestone,
  passOpening,
  type Phone,
  refresh,
  returnToApp,
  SAFE_AREA,
  syncStatus,
  taskCard,
} from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { type StaticServer, startStaticServer } from './static-server.ts';
import { timeLimit } from './time-limit.ts';

// Eigener Server auf eigenem Port (playwright.config.ts): Die Spec stellt den zweiten Deploy nach, indem sie den
// ausgelieferten Build austauscht. Die Commit-Kennungen schreibt e2e/build-versions.ts in die Builds.
const PORT = 4176;
const OLD = { dir: 'dist-e2e/old', commit: 'e2e0004' };
const CURRENT = { dir: 'dist-e2e/current', commit: 'e2e0005' };
let server: StaticServer;

test.beforeAll(async () => {
  server = await startStaticServer(OLD.dir, PORT);
  await mkdir('screenshots', { recursive: true });
});
test.afterAll(async () => {
  await server.close();
});
test.beforeEach(() => {
  server.deploy(OLD.dir);
});
test.afterEach(closePhones);
// Zwei Geräte, mehrere Kapitel auf dem Server, ein Update: Unter Last reicht die übliche Minute nicht.
test.describe.configure({ timeout: timeLimit(180_000) });

const content = JSON.parse(await readFile('generated/content.json', 'utf8')) as Content;
/** Das Kapitel, das die alte App nicht kennt, und die Zahl der Kapitel davor. */
const last = content.chapters.at(-1)!;
const known = content.chapters.length - 1;
if (known < 1) throw new Error('Die alte App braucht mindestens ein Kapitel, das sie kennt');
const first = last.tasks.find((task) => task.id === last.taskOrder[0])!;
/** Hinweis der alten App (src/App.svelte), wenn das Haus weiter ist als ihr Bündel. */
const FURTHER_ALONG = 'This house is further along than this version of the app. Please update it in the settings.';

/** Alles, was die Seite an Fehlern meldet: in der Konsole und als nicht abgefangene Ausnahme. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

/** Rückkehr in die App nach einer Weile: Die Uhr der Seite geht eine Stunde vor, sonst bremst die Suche nach Updates (höchstens einmal pro Minute). */
async function returnAfterAWhile(page: Page): Promise<void> {
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 60 * 60 * 1000;
  });
  await returnToApp(page);
}

/** Nur der Hinweis, nichts von dem, was das neue Kapitel zeigen würde. */
async function expectNotice(page: Page, where: string): Promise<void> {
  await expect(page.getByText(FURTHER_ALONG), where).toBeVisible();
  await expect(page.getByTestId('task'), where).toHaveCount(0);
  await expect(page.getByTestId('task-done'), where).toHaveCount(0);
}

/** Alles von früher ist da: auf Home eine Tür je gespieltem Kapitel, die sich öffnen lässt, auf Gifts jeder Gutschein. */
async function expectEarlier(page: Page): Promise<void> {
  await openTab(page, 'Home');
  await expect(page.getByTestId('past-chapter')).toHaveCount(known);
  for (const chapter of content.chapters.slice(0, known)) {
    await page.getByTestId('past-chapter').filter({ hasText: chapter.title }).click();
    await expect(page.getByTestId('past-progress')).toHaveText(new RegExp(`^${chapter.tasks.length} tasks together`));
    await expect(page.locator('svg[data-piece]').first()).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByText(FURTHER_ALONG)).toBeVisible();
  }
  await openTab(page, 'Gifts');
  for (const coupon of content.chapters.slice(0, known).flatMap((chapter) => chapter.coupons)) {
    await expect(page.getByTestId('gift').filter({ hasText: coupon.text })).toHaveCount(1);
  }
  // Hinterlegen ließe sich nur für das Kapitel, das diese App nicht kennt.
  await expect(page.getByLabel('Your promise')).toHaveCount(0);
}

/** Die Versionszeile in den Einstellungen nennt diese Kennung. */
async function expectVersion(page: Page, commit: string): Promise<void> {
  await openSettings(page);
  await expect(page.getByTestId('version-line')).toContainText(commit);
  await closeSettings(page);
}

/** Tippt in der Hinweiszeile auf "Update" und wartet, bis die neue Version geladen ist. */
async function applyUpdate(page: Page, commit: string): Promise<void> {
  const banner = page.getByTestId('update-banner');
  await expect(banner).toContainText('New version');
  await banner.getByRole('button', { name: 'Update' }).click();
  // Die Seite lädt neu; das Telefon bleibt gekoppelt. Das Kapitel hat schon begonnen, seinen Auftakt kennt erst die neue App.
  await expect(banner).toBeHidden();
  if (last.opening) {
    await expect(openingScene(page)).toContainText(last.title);
    await passOpening(page);
  }
  await expect(page.getByTestId('house-names')).toHaveText(/^(Ada & Bao|Bao & Ada)$/);
  await expectVersion(page, commit);
}

/** Die aufgedeckten Antworten der ersten Aufgabe (ältere Fragen, über deren Tipp noch zu entscheiden ist, stehen daneben). */
const revealOfFirst = (page: Page) => page.locator(`[data-testid="reveal"][data-task="${first.id}"]`);

/** Beantwortet die erste Aufgabe des letzten Kapitels (eine Frage) auf dem Gerät: eigene Antwort und Tipp. */
async function answerFirst(page: Page, own: number, guess: number): Promise<void> {
  if (first.type !== 'knowme') throw new Error('Die erste Aufgabe des letzten Kapitels ist keine Frage – der Test muss sie anders spielen');
  const { answer } = first;
  if (answer.kind === 'choice') {
    await page.getByTestId('knowme-own').getByRole('radio', { name: answer.options[own % answer.options.length]!, exact: true }).click();
    await page.getByTestId('knowme-guess').getByRole('radio', { name: answer.options[guess % answer.options.length]!, exact: true }).click();
  } else if (answer.kind === 'text') {
    await page.getByTestId('knowme-own').locator('input').fill(`Answer ${own}`);
    await page.getByTestId('knowme-guess').locator('input').fill(`Guess ${guess}`);
  } else {
    throw new Error(`Antwortart ${answer.kind} der ersten Aufgabe kennt der Test nicht`);
  }
  await page.getByRole('button', { name: 'Lock it in' }).click();
}

/** Zwei Geräte mit der alten App; alle Kapitel, die sie kennt, sind auf dem Server gespielt (das letzte davon am heutigen Tag der Uhr). */
async function oldApp(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA, keepOpening: true });
  for (const { page } of [a, b]) await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await finishChapters(a, b, known);
  return { a, b };
}

/** Am Folgetag gleicht dieses Telefon ab: Der Server beginnt das letzte Kapitel, die App kennt es nicht. */
async function nextDay(phones: Phone[]): Promise<void> {
  await daysLater(phones, known);
  await refresh(phones[0]!.page);
}

/** Die Antwort des Servers auf den Abgleich, der das Umstellen eines Stücks mitbringt. */
const movedReply = (page: Page) => page.waitForResponse((response) => response.url() === `${localApi()}/sync` && (response.request().postData() ?? '').includes('piece.move'));

test('alte App: bis zum Wechsel wie gewohnt, danach ein Hinweis statt der Aufgabe, dann "Update" ohne neues Koppeln; der Partner zieht nach', async ({ browser }) => {
  const { a, b } = await oldApp(browser);
  const errors = { a: watchErrors(a.page), b: watchErrors(b.page) };

  // Am selben Tag läuft alles wie gewohnt: Haus, Today, Gifts.
  for (const { page } of [a, b]) {
    await returnToApp(page);
    await openTab(page, 'Today');
    await expect(page.getByTestId('task-done')).toContainText('A new task arrives tomorrow.');
    await expect(page.getByText(FURTHER_ALONG)).toHaveCount(0);
    await openTab(page, 'Home');
    await expect(page.getByTestId('house-names')).toHaveText(/Ada & Bao|Bao & Ada/);
    await openTab(page, 'Gifts');
    await expect(page.getByRole('heading', { name: 'Gifts', level: 2 })).toBeVisible();
  }

  // Und der neue Worker nimmt an, was die alte App in ihrem Kapitel tut: A stellt ein Stück um, B sieht es am neuen Platz.
  const reply = movedReply(a.page);
  const spot = await moveSomePiece(a.page);
  const { results } = (await (await reply).json()) as { results: { outcome: string }[] };
  expect(results).toEqual([expect.objectContaining({ outcome: 'applied' })]);
  const moved = (page: Page) => page.locator(`svg[data-piece][data-spot="${spot}"]`);
  await expect(moved(a.page)).toHaveCount(1);
  const pieceId = await moved(a.page).getAttribute('data-piece');
  await returnToApp(b.page);
  await openTab(b.page, 'Home');
  await expect(moved(b.page)).toHaveAttribute('data-piece', pieceId!);

  // Am Folgetag ist der Server im nächsten Kapitel, die App kennt es nicht: der Hinweis, keine Fehler, alles bedienbar.
  await nextDay([a, b]);
  await returnToApp(b.page);
  for (const [label, phone] of [['', a], ['partner-', b]] as const) {
    const { page } = phone;
    await expect(syncStatus(page)).toHaveText('Up to date.');
    for (const [tab, name] of [['Home', 'home'], ['Today', 'today'], ['Gifts', 'gifts']] as const) {
      await openTab(page, tab);
      await expectNotice(page, `${label}${name}`);
      await checkScreen(page, `old-app-${label}${name}`);
    }
    await expectEarlier(page);
    await openSettings(page);
    await expect(page.getByTestId('version-line')).toContainText(OLD.commit);
    await checkScreen(page, `old-app-${label}settings`);
    await closeSettings(page);
    // Abgleichen geht weiter, ohne dass der Hinweis verschwindet oder etwas bricht.
    await refresh(page);
    await expectNotice(page, `${label}nach dem Abgleich`);
  }
  expect(errors.a, 'Fehler im Gerät A nach dem Wechsel').toEqual([]);
  expect(errors.b, 'Fehler im Gerät B nach dem Wechsel').toEqual([]);

  // Zweiter Deploy: Bei der Rückkehr in die App erscheint der Update-Hinweis; Tippen darauf lädt die neue Version.
  server.deploy(CURRENT.dir);
  await returnAfterAWhile(a.page);
  await expectVersion(a.page, OLD.commit);
  await applyUpdate(a.page, CURRENT.commit);

  // Ohne neues Koppeln steht A im letzten Kapitel: erste Aufgabe, bei einer Reise der erste Halt.
  await openSettings(a.page);
  await expect(a.page.getByTestId('pairing-status')).toContainText('Linked as Ada.');
  await closeSettings(a.page);
  await openTab(a.page, 'Today');
  await expect(taskCard(a.page)).toHaveAttribute('data-task', first.id);
  await expect(a.page.getByTestId('today-progress')).toHaveText(`0 of ${last.tasks.length} tasks done.`);
  await expect(a.page.getByText(FURTHER_ALONG)).toHaveCount(0);
  await openTab(a.page, 'Home');
  await expect(a.page.locator('.eyebrow', { hasText: /^Chapter / })).toHaveText(`Chapter ${last.number}`);
  if (isTrip(last)) {
    const stop = last.route.stops[0]!;
    await expect(a.page.getByTestId('progress')).toContainText(`Stop 1 of ${last.route.stops.length} · ${stop.name}`);
    await expect(a.page.getByTestId('trip-map')).toBeVisible();
  }

  // B hat nicht aktualisiert und sieht weiter nur den Hinweis – auch nach einem Abgleich.
  await returnToApp(b.page);
  await expect(syncStatus(b.page)).toHaveText('Up to date.');
  await expectNotice(b.page, 'Partner nach dem Deploy');
  await expectVersion(b.page, OLD.commit);

  // A tut seinen Schritt an der ersten Aufgabe.
  await openTab(a.page, 'Today');
  await answerFirst(a.page, 0, 1);
  await expect(a.page.getByTestId('task-waiting')).toBeVisible();

  // B aktualisiert, sieht, dass A schon geantwortet hat, und beide schließen die Aufgabe gemeinsam ab.
  await returnAfterAWhile(b.page);
  await applyUpdate(b.page, CURRENT.commit);
  await openTab(b.page, 'Today');
  await expect(taskCard(b.page)).toHaveAttribute('data-task', first.id);
  await expect(b.page.getByTestId('partner-in')).toContainText('Ada');
  await answerFirst(b.page, 1, 1);
  await expect(revealOfFirst(b.page)).toBeVisible();

  await returnToApp(a.page);
  await expect(revealOfFirst(a.page)).toBeVisible();
  for (const { page } of [a, b]) {
    await passMilestone(page);
    await expect(page.getByTestId('task-done')).toBeVisible();
    await expect(page.getByTestId('today-progress')).toHaveText(new RegExp(`^1 of ${last.tasks.length} tasks done\\.`));
  }
  expect(errors.a, 'Fehler im Gerät A bis zum Ende').toEqual([]);
  expect(errors.b, 'Fehler im Gerät B bis zum Ende').toEqual([]);
});

/** Stellt auf Home ein Stück auf einen freien Platz um – die erste Änderung, die sich im fertigen Haus noch machen lässt. */
async function moveSomePiece(page: Page): Promise<string> {
  await openTab(page, 'Home');
  const pieces = page.locator('button.piece');
  const count = await pieces.count();
  for (let i = 0; i < count; i++) {
    await pieces.nth(i).click();
    await page.getByTestId('piece-bar').getByRole('button', { name: 'Move' }).click();
    const target = page.locator('button.target').first();
    if ((await target.count()) > 0) {
      const spot = (await target.getAttribute('data-spot')) ?? '';
      await target.click();
      return spot;
    }
    await page.getByTestId('placing-bar').getByRole('button', { name: 'Cancel' }).click();
  }
  throw new Error('Im fertigen Haus lässt sich kein Stück umstellen');
}

test('wartet ein Update, während der Auftakt über den offenen Einstellungen erscheint, bleiben "Update" und "Let\'s go" beide frei', async ({ browser }) => {
  test.skip(!last.opening, 'Das letzte Kapitel hat keinen Auftakt');
  // Diesmal kennt die App das letzte Kapitel schon; der andere Build dient nur als neuere Version, auf die sie stößt.
  server.deploy(CURRENT.dir);
  const { a, b } = await oldApp(browser);
  await openSettings(a.page);
  server.deploy(OLD.dir);
  await daysLater([a, b], known);
  await returnAfterAWhile(a.page);

  const button = openingScene(a.page).getByRole('button', { name: "Let's go" });
  const banner = a.page.getByTestId('update-banner');
  await expect(button).toBeVisible();
  await expect(banner.getByRole('button', { name: 'Update' })).toBeVisible();
  const [over, under] = [await banner.boundingBox(), await button.boundingBox()];
  expect(over!.y + over!.height, 'der Hinweis endet über dem Knopf').toBeLessThanOrEqual(under!.y);
  await passOpening(a.page);
  await expect(banner).toBeVisible();
});

test('alte App: eine Aktion aus der Warteschlange, die erst nach dem Wechsel ankommt, hält nichts fest', async ({ browser }) => {
  const { a, b } = await oldApp(browser);
  const errors = watchErrors(b.page);
  await returnToApp(b.page);

  // Am letzten Tag des alten Kapitels stellt B ohne Netz ein Stück um; die Änderung wartet in der Warteschlange.
  await b.context.setOffline(true);
  await moveSomePiece(b.page);
  await expect(syncStatus(b.page)).toHaveText('Offline. 1 change waiting to be sent.');

  // Währenddessen beginnt auf dem Server das nächste Kapitel.
  await nextDay([a, b]);
  await expectNotice(a.page, 'Gerät A');

  // B ist wieder im Netz: Die Aktion geht hinaus, trifft auf das neue Kapitel und wird abgelehnt – und die Warteschlange ist leer.
  // Die App gleicht schon beim Ereignis "online" ab: Wer erst danach auf die Antwort wartet, verpasst sie womöglich.
  const sent = movedReply(b.page);
  await b.context.setOffline(false);
  errors.length = 0;
  await returnToApp(b.page);
  const response = await sent;
  const [action] = (JSON.parse(response.request().postData() ?? '{}') as { actions: { id: string }[] }).actions;
  const { results } = (await response.json()) as { results: { id: string; outcome: string }[] };
  expect(results).toEqual([expect.objectContaining({ id: action!.id, outcome: 'rejected' })]);
  await expect(syncStatus(b.page)).toHaveText('Up to date.');
  await expect(b.page.getByTestId('rejected-note')).toBeVisible();
  await b.page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(b.page.getByTestId('rejected-note')).toHaveCount(0);
  await expectNotice(b.page, 'Gerät B nach der Warteschlange');

  // Die App gleicht weiter ab, und mit dem Update steht B im letzten Kapitel.
  await refresh(b.page);
  await expect(syncStatus(b.page)).toHaveText('Up to date.');
  server.deploy(CURRENT.dir);
  await returnAfterAWhile(b.page);
  await applyUpdate(b.page, CURRENT.commit);
  await openTab(b.page, 'Today');
  await expect(taskCard(b.page)).toHaveAttribute('data-task', first.id);
  await expect(syncStatus(b.page)).toHaveText('Up to date.');
  expect(errors, 'Fehler im Gerät B nach dem Wechsel').toEqual([]);
});
