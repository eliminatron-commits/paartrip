// Filme an ihrer Stelle der Reise (Kapitel 3, Phase C), mit zwei Geräten über die Oberfläche: nach dem Auftakt, bei der Ankunft
// an einem Halt, vor der Szene eines Meilensteins – und zum Wiederansehen auf Home und im Reisetagebuch. Gespielt wird die
// Test-Seereise "Test Voyage" (Präfix t5-, scripts/test-voyage.ts): fünf Halte, Filme an den ersten drei. Wie ein Film selbst läuft,
// prüft film.spec.ts; Boot, Seekarte und Kurswahl prüft voyage.spec.ts.
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  closePhones,
  daysLater,
  finishChapter,
  openingScene,
  openTab,
  passMilestone,
  type Phone,
  returnToApp,
  SAFE_AREA,
  testRoute,
  voyageMorning,
} from './phones.ts';
import { checkScreen, inSafeAreas, smallTargets, textContrast } from './screen-checks.ts';
import { realChapterCount, testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.describe.configure({ mode: 'parallel' });
// Bis zur Seereise spielt der Server fünf Kapitel.
test.setTimeout(timeLimit(120_000));
test.afterEach(closePhones);

const { voyage } = testChapters();
type Film = { id: string; title: string };
const filmNamed = (name: string): Film => voyage.films!.find(({ id }) => id.endsWith(name))!;
const [OPENING, ISLAND, REEF, ROOM, CAPE] = [filmNamed('film-opening'), filmNamed('film-island'), filmNamed('film-reef'), filmNamed('film-room'), filmNamed('film-cape')];

const film = (page: Page) => page.getByTestId('film');
const button = (page: Page, name: string) => film(page).getByRole('button', { name, exact: true });
const offer = (page: Page) => page.getByTestId('film-offer');
const milestone = (page: Page) => page.getByTestId('milestone');

/** Tippt auf "Refresh" und wartet den Abgleich ab; Auftakt und Filme, die er bringt, bleiben stehen. */
async function sync(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('button', { name: 'Refresh', includeHidden: true })).not.toHaveAttribute('aria-busy', 'true');
}

/** Zwei Geräte am ersten Tag der Seereise: Der Auftakt steht über der App. */
async function setOut(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await voyageMorning(browser);
  for (const { page } of [a, b]) {
    await sync(page);
    await expect(openingScene(page)).toBeVisible();
  }
  return { a, b };
}

async function depart(page: Page): Promise<void> {
  await openingScene(page).getByRole('button', { name: voyage.opening!.button! }).click();
}

/** Der Film steht als Titelkarte über der App. */
async function card(page: Page, { id, title }: Film): Promise<void> {
  await expect(film(page)).toHaveAttribute('data-film', id);
  await expect(film(page).getByRole('heading', { name: title })).toBeVisible();
}

/** Startet den Film von der Titelkarte und überspringt ihn. */
async function watchAndSkip(page: Page): Promise<void> {
  await button(page, 'Watch').click();
  await button(page, 'Skip').click();
  await expect(film(page)).toHaveCount(0);
}

const later = async (page: Page) => {
  await button(page, 'Later').click();
  await expect(film(page)).toHaveCount(0);
};

/** Der Tag der gestellten Uhr: Was der Server spielt, geschieht heute. */
const today = (phone: Phone) => `&now=${encodeURIComponent(phone.clock!)}`;

/** Erledigt auf dem Server so viele Aufgaben, ohne Tage zu warten. Die letzte bleibt erledigt stehen. */
async function finishTasks(phone: Phone, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) await testRoute(phone, 'finish-task', today(phone));
}
const nextTask = (phone: Phone) => testRoute(phone, 'next-task', today(phone));

/** Hält fest, in welcher Reihenfolge Film und Szene ins Dokument kommen – auch wenn eines nur ein Bild lang da ist. */
async function recordScenes(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { scenes: string[] }).scenes = []);
    new MutationObserver((records) => {
      for (const node of records.flatMap(({ addedNodes }) => [...addedNodes])) {
        if (!(node instanceof Element)) continue;
        for (const name of ['film', 'milestone']) if (node.matches(`[data-testid="${name}"]`) || node.querySelector(`[data-testid="${name}"]`)) seen.push(name);
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { scenes: string[] }).scenes);
}

async function openJournal(page: Page): Promise<void> {
  await openTab(page, 'Home');
  await page.getByTestId('journal-button').click();
  await expect(page.getByTestId('journal')).toBeVisible();
}

const journalFilms = (page: Page) => page.getByTestId('journal-film').evaluateAll((all) => all.map((element) => element.getAttribute('data-film')));

test('nach dem Auftakt kommt der Film von selbst, auf jedem Gerät einmal', async ({ browser }) => {
  const { a, b } = await setOut(browser);
  // Vor dem Aufbruch wartet er.
  await expect(film(a.page)).toHaveCount(0);
  await depart(a.page);
  await card(a.page, OPENING);
  await expect(openingScene(a.page)).toHaveCount(0);
  await watchAndSkip(a.page);
  await expect(a.page.getByTestId('house-names')).toBeVisible();
  // Gesehen oder übersprungen: Home bietet ihn nicht mehr an, auch nach dem Neuladen kommt er nicht wieder.
  await expect(offer(a.page)).toHaveCount(0);
  await a.page.reload();
  await expect(a.page.getByTestId('house-names')).toBeVisible();
  await expect(offer(a.page)).toHaveCount(0);
  await expect(film(a.page)).toHaveCount(0);
  // Das andere Gerät hat davon nichts: Dort stehen Auftakt und Film noch bevor.
  await expect(openingScene(b.page)).toBeVisible();
  await depart(b.page);
  await card(b.page, OPENING);
});

test('„Later“: Er kommt nicht wieder von selbst, liegt aber still auf Home und im Reisetagebuch', async ({ browser }) => {
  const { a } = await setOut(browser);
  const { page } = a;
  await depart(page);
  await card(page, OPENING);
  await later(page);
  await expect(offer(page)).toHaveText(OPENING.title);
  await page.reload();
  await expect(offer(page)).toBeVisible();
  await expect(film(page)).toHaveCount(0);
  await checkScreen(page, 'film-home');
  await offer(page).click();
  await card(page, OPENING);
  await watchAndSkip(page);
  await expect(offer(page)).toHaveCount(0);

  await openJournal(page);
  expect(await journalFilms(page)).toEqual([OPENING.id]);
  await page.getByTestId('journal-film').scrollIntoViewIfNeeded();
  await checkScreen(page, 'film-tagebuch');
  // Wieder ansehen, so oft man mag; danach steht das Tagebuch da wie vorher.
  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId('journal-film').click();
    await card(page, OPENING);
    await watchAndSkip(page);
    await expect(page.getByTestId('journal')).toBeVisible();
  }
  // Von den Filmen, die noch kommen, steht nirgends etwas.
  for (const { title } of [ISLAND, REEF, ROOM, CAPE]) await expect(page.getByText(title)).toHaveCount(0);
});

test('kann das Gerät nichts sichern, kommt er trotzdem nur einmal, solange die App offen ist', async ({ browser }) => {
  const { a } = await setOut(browser);
  const { page } = a;
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('voll', 'QuotaExceededError');
    };
  });
  await depart(page);
  await card(page, OPENING);
  await watchAndSkip(page);
  await returnToApp(page);
  await openTab(page, 'Today');
  await openTab(page, 'Home');
  await expect(film(page)).toHaveCount(0);
  await expect(offer(page)).toHaveCount(0);
});

test('vor der Szene des Meilensteins kommt ihr Film; danach geht es mit Szene und Geschenk weiter', async ({ browser }) => {
  const { a, b } = await setOut(browser);
  const { page } = a;
  await depart(page);
  await card(page, OPENING);
  await later(page);

  // Bis zur ersten Aufgabe am zweiten Halt. Zuerst die Szene des ersten Halts, sie hat keinen Film.
  await finishTasks(a, 2);
  await nextTask(a);
  await sync(page);
  await expect(milestone(page)).toBeVisible();
  await expect(film(page)).toHaveCount(0);
  await passMilestone(page);
  await expect(milestone(page)).toHaveCount(0);
  // Seit dem Öffnen kam schon einer von selbst: Der zur Ankunft wartet auf Home …
  await expect(offer(page)).toHaveText(ISLAND.title);
  await expect(film(page)).toHaveCount(0);
  // … und kommt, sobald die App wieder geöffnet wird.
  await returnToApp(page);
  await card(page, ISLAND);
  await later(page);

  // Der Film vor der Szene wartet nicht: Er gehört zu ihr.
  await finishTasks(a, 2);
  const scenes = await recordScenes(page);
  await sync(page);
  await card(page, ROOM);
  await expect(milestone(page)).toHaveCount(0);
  await watchAndSkip(page);
  await expect(milestone(page)).toBeVisible();
  await expect(milestone(page)).toContainText(voyage.story.find((s) => s.milestone === 4)!.title);
  expect(await scenes()).toEqual(['film', 'milestone']);
  await passMilestone(page);

  // Auf der Seite dieses Halts liegen beide, in ihrer Reihenfolge.
  await openJournal(page);
  expect(await journalFilms(page)).toEqual([ISLAND.id, ROOM.id]);
  await page.getByTestId('journal-film').last().scrollIntoViewIfNeeded();
  await checkScreen(page, 'film-tagebuch-zwei');
  await page.getByTestId('journal-prev').click();
  expect(await journalFilms(page)).toEqual([OPENING.id]);

  // Am nächsten Halt bietet Home nur noch dessen Film an, keinen von früher.
  await page.getByRole('button', { name: 'Back' }).click();
  await nextTask(a);
  await sync(page);
  await expect(offer(page)).toHaveText(CAPE.title);

  // Der andere war so lange nicht da und ist gleich am dritten Halt. Die Szenen stehen noch aus – und vor der zweiten ihr Film.
  await depart(b.page);
  await card(b.page, OPENING);
  await later(b.page);
  await sync(b.page);
  await expect(milestone(b.page)).toContainText(voyage.story.find((s) => s.milestone === 2)!.title);
  await passMilestone(b.page);
  await card(b.page, ROOM);
  await expect(milestone(b.page)).toHaveCount(0);
  await later(b.page);
  await expect(milestone(b.page)).toContainText(voyage.story.find((s) => s.milestone === 4)!.title);
});

test('endet die App im Film vor der Szene, steht danach gleich die Szene da', async ({ browser }) => {
  const { a } = await setOut(browser);
  const { page } = a;
  await depart(page);
  await card(page, OPENING);
  await later(page);
  await finishTasks(a, 4);
  await sync(page);
  // Der erste Halt hat keinen Film zu seiner Szene.
  await expect(milestone(page)).toBeVisible();
  await passMilestone(page);
  await card(page, ROOM);
  await button(page, 'Watch').click();
  await expect(film(page)).toHaveAttribute('data-stage', 'film', { timeout: timeLimit(20_000) });
  await page.reload();
  await expect(milestone(page)).toBeVisible();
  await expect(film(page)).toHaveCount(0);
  await passMilestone(page);
  // Ansehen lässt er sich weiter; die Titelkarte bietet zuerst die ruhige Fassung an.
  await openJournal(page);
  await page.locator(`[data-testid="journal-film"][data-film="${ROOM.id}"]`).click();
  await expect(button(page, 'Read it quietly')).toBeVisible();
});

/** Ab jetzt bekommt die Seite keine WebGL-Grafik mehr; andere Zeichenflächen gehen weiter. */
const withoutGraphics = (page: Page) =>
  page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : real.call(this, kind, ...rest);
    } as never;
  });

/** Blättert die ruhige Fassung ohne Bild durch; jede Seite ist vor der Zeichnung zu lesen und liegt in der Safe Area. */
async function readThrough(page: Page, name: string): Promise<void> {
  await button(page, 'Watch').click();
  await expect(film(page)).toHaveAttribute('data-stage', 'pages', { timeout: timeLimit(20_000) });
  await expect(page.getByTestId('film-drawing')).toBeVisible();
  await page.screenshot({ path: `screenshots/${name}.png` });
  expect(await inSafeAreas(page, SAFE_AREA)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);
  while (await button(page, 'Next').isVisible()) {
    expect(await textContrast(page)).toBeGreaterThan(4.5);
    await button(page, 'Next').click();
  }
  // Der Titel ist die größte Schrift: auch auf kleinen iPhones und im Querformat über der Zeichnung.
  for (const [suffix, width, height] of [['klein', 375, 667], ['quer', 956, 440], ['ende', 440, 956]] as const) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `screenshots/${name}-${suffix}.png` });
    expect(await textContrast(page), suffix).toBeGreaterThan(4.5);
  }
  await button(page, 'Done').click();
  await expect(film(page)).toHaveCount(0);
}

test('ohne Grafik stehen die Texte nach dem Auftakt über dessen Zeichnung', async ({ browser }) => {
  const { page } = (await setOut(browser)).a;
  await withoutGraphics(page);
  await depart(page);
  await card(page, OPENING);
  await readThrough(page, 'film-zeichnung-auftakt');
  await expect(page.getByTestId('house-names')).toBeVisible();
});

test('ohne Grafik stehen die Texte an einem Halt über dessen Landschaft, danach kommt die Szene', async ({ browser }) => {
  const { a } = await setOut(browser);
  const { page } = a;
  await withoutGraphics(page);
  await depart(page);
  await card(page, OPENING);
  await later(page);
  await finishTasks(a, 4);
  await sync(page);
  await expect(milestone(page)).toBeVisible();
  await passMilestone(page);
  await card(page, ROOM);
  await readThrough(page, 'film-zeichnung-halt');
  await expect(milestone(page)).toBeVisible();
});

test('ist die Reise vorbei, liegen alle Filme im Reisetagebuch; von selbst kommt keiner mehr', async ({ browser }) => {
  const { a, b } = await setOut(browser);
  const { page } = a;
  await finishChapter(a);
  await daysLater([a, b], realChapterCount() + 4);
  await page.reload();
  await expect(page.getByTestId('house-names')).toBeVisible();
  await expect(openingScene(page)).toHaveCount(0);
  await expect(film(page)).toHaveCount(0);
  await expect(offer(page)).toHaveCount(0);

  await page.getByTestId('past-chapter').filter({ hasText: voyage.title }).click();
  await page.getByTestId('journal-button').click();
  await expect(page.getByTestId('journal')).toBeVisible();
  while (await page.getByTestId('journal-prev').isVisible()) await page.getByTestId('journal-prev').click();
  const pages: (string | null)[][] = [];
  for (let i = 0; i < 5; i += 1) {
    pages.push(await journalFilms(page));
    if (i < 4) await page.getByTestId('journal-next').click();
  }
  // Der Film der Insel, die es nicht wurde, liegt nirgends.
  expect(pages).toEqual([[OPENING.id], [ISLAND.id, ROOM.id], [CAPE.id], [], []]);
  // Der letzte lässt sich ansehen und führt hierher zurück.
  for (let i = 0; i < 2; i += 1) await page.getByTestId('journal-prev').click();
  await page.getByTestId('journal-film').click();
  await card(page, CAPE);
  await watchAndSkip(page);
  await expect(page.getByTestId('journal')).toBeVisible();
});
