// Die Seereise auf Home (Kapitel 3, Phase D), mit zwei Geräten über die Oberfläche: das Boot mit Deck und Kajüte, wie es an den
// Häfen wächst, die Baustelle am Steg, die Seekarte und die Kurswahl. Gespielt wird die Test-Seereise "Test Voyage" (Präfix t5-,
// scripts/test-voyage.ts): fünf Halte, der erste Tag jedes Halts noch auf See, gebaut wird an Aufgabe 4 und den Aufgaben 8 bis 10.
// Erwartet wird, was die Inhalte sagen. Die Filme prüft film-trip.spec.ts.
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  catchUp,
  closePhones,
  daysLater,
  finishChapter,
  motions,
  moveCard,
  openingScene,
  openTab,
  type Phone,
  pieceInHouse,
  recordMotion,
  SAFE_AREA_LANDSCAPE,
  taskCard,
  testRoute,
  voyageChapter,
  voyageMorning,
} from './phones.ts';
import { duplicateIds, expectNoSideScroll, expectStopsTappable, expectTagsReadable, landscape } from './map-checks.ts';
import { checkScreen } from './screen-checks.ts';
import { realChapterCount, testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.describe.configure({ mode: 'parallel' });
// Bis zur Seereise spielt der Server fünf Kapitel.
test.setTimeout(timeLimit(120_000));
test.afterEach(closePhones);

const { voyage } = testChapters();
const { stops, forks, start } = voyage.route;
const boat = voyage.boat!;
const [pier, island, cape, wharf, home] = stops as [(typeof stops)[0], (typeof stops)[0], (typeof stops)[0], (typeof stops)[0], (typeof stops)[0]];
const reef = forks![0]!.other;
const course = forks![0]!.question;
const [carpenter, shipwright] = boat.yards as [(typeof boat.yards)[0], (typeof boat.yards)[0]];

const boatOn = (page: Page) => page.getByTestId('boat');
const scene = (page: Page) => page.getByTestId('boat-view');
const side = (page: Page, name: 'On deck' | 'Below deck') => page.getByRole('group', { name: 'Where to look' }).getByRole('button', { name: new RegExp(`^${name}`) });
const stop = (page: Page, id: string) => page.locator(`[data-testid="stop"][data-stop="${id}"]`);
const board = (page: Page) => page.getByTestId('yard-board');
const hint = (page: Page) => page.getByTestId('meeting-hint');
const journal = (page: Page) => page.getByTestId('journal');

/** Spielt auf dem Server, bis Aufgabe Nummer `n` offen ist; die Geräte stehen danach auf Home, an Filmen und Szenen vorbei. */
async function openDay(phones: Phone[], n: number): Promise<void> {
  await testRoute(phones[0]!, 'open-task', `&task=${voyage.taskOrder[n - 1]}`);
  for (const { page } of phones) {
    await catchUp(page);
    await openTab(page, 'Home');
  }
}

async function setOut(browser: Browser, n = 1): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await voyageChapter(browser);
  if (n > 1) await openDay([a, b], n);
  return { a, b };
}

/** Wechselt die Ansicht und wartet, bis der Blick dort angekommen ist. */
async function look(page: Page, name: 'On deck' | 'Below deck'): Promise<void> {
  await side(page, name).click();
  await arrived(page, name === 'On deck' ? 'deck' : 'below');
}
async function arrived(page: Page, view: 'deck' | 'below'): Promise<void> {
  await expect(scene(page)).toHaveAttribute('data-view', view);
  await expect(scene(page).locator('.view')).toHaveCount(1);
}

/** Beide Ansichten des Boots als Bild, mit Rändern, Tap-Zielen und ohne doppelte id. */
async function checkBoat(page: Page, name: string, area?: Parameters<typeof checkScreen>[2]): Promise<void> {
  for (const view of ['On deck', 'Below deck'] as const) {
    await look(page, view);
    await scene(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const where = `${name}-${view === 'On deck' ? 'deck' : 'kajuete'}`;
    await checkScreen(page, where, area);
    await expectNoSideScroll(page, where);
    expect(await duplicateIds(page), where).toEqual([]);
  }
  await look(page, 'On deck');
}

async function checkMap(page: Page, name: string): Promise<void> {
  await page.getByTestId('trip-map').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expectTagsReadable(page, name);
  await expectStopsTappable(page, name);
  await page.getByTestId('trip-map').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, name);
}

/** Wo das Boot auf der Karte steht (Mitte der Unterkante), in Einheiten der Karte. */
const shipSpot = (page: Page) =>
  page.getByTestId('ship').evaluate((ship) => {
    const chart = ship.parentElement!.getBoundingClientRect();
    const box = ship.getBoundingClientRect();
    return { x: ((box.left + box.width / 2 - chart.left) / chart.width) * 400, y: ((box.bottom - chart.top) / chart.width) * 400, width: box.width };
  });

async function answerCourse(page: Page, own: string, guess: string): Promise<void> {
  await openTab(page, 'Today');
  await expect(taskCard(page)).toHaveAttribute('data-task', course);
  await page.getByTestId('knowme-own').getByRole('radio', { name: own, exact: true }).click();
  await page.getByTestId('knowme-guess').getByRole('radio', { name: guess, exact: true }).click();
  await page.getByRole('button', { name: 'Lock it in' }).click();
}

/** Der zweite Tag, beide haben gewählt: Ada die Insel, Bao das Riff. Keiner tippt richtig, also entscheidet der Kapitän – diesmal Bao. */
async function chooseReef(a: Phone, b: Phone): Promise<void> {
  await answerCourse(a.page, island.name, island.name);
  await openTab(a.page, 'Home');
  await expect(stop(a.page, reef.id), 'noch ist nichts entschieden').toHaveText(`${reef.name}?`);
  await answerCourse(b.page, reef.name, reef.name);
  for (const { page } of [a, b]) await catchUp(page);
}

/** Stellt das Stück auf den ersten leuchtenden Platz und liefert dessen id. */
async function placeFirst(page: Page, pieceId: string): Promise<string> {
  const target = scene(page).locator('button.target').first();
  await expect(target).toBeVisible();
  await expect(target).toBeInViewport({ ratio: 0.9 });
  const spotId = (await target.getAttribute('data-spot')) ?? '';
  await target.click();
  await expect(pieceInHouse(page, pieceId)).toHaveAttribute('data-spot', spotId);
  return spotId;
}
const viewOf = (spotId: string) => voyage.rooms.find((room) => room.spots.some((spot) => spot.id === spotId))!.view!;

test('erster Tag: noch auf See – kein Bus, keine Postkarte, das Boot auf halbem Weg, das Licht zu Hause brennt schon', async ({ browser }) => {
  const { a } = await setOut(browser);
  const { page } = a;
  await expect(page.getByTestId('progress')).toContainText(`Stop 1 of ${stops.length} · on the way to ${pier.name}`);
  await expect(boatOn(page)).toHaveAttribute('data-stop', 'crossing');
  await expect(page.getByTestId('bus')).toHaveCount(0);
  await expect(page.getByTestId('postcard-hint')).toHaveCount(0);
  await expect(hint(page)).toHaveCount(0);
  await expect(board(page)).toHaveCount(0);

  await expect(page.getByTestId('harbour')).toHaveText(start!.name);
  await expect(stop(page, pier.id)).toHaveText(`Next: ${pier.name}`);
  // Was noch kommt, bleibt eine Überraschung; nur das Licht am letzten Halt ist schon zu sehen.
  for (const later of [island, reef, cape, wharf, home]) {
    await expect(stop(page, later.id)).toHaveAttribute('data-state', 'ahead');
    await expect(stop(page, later.id)).toHaveText('');
  }
  await expect(stop(page, home.id)).toHaveClass(/light/);
  const at = await shipSpot(page);
  expect(at.width).toBeLessThan(40);
  expect(at.y).toBeGreaterThan(start!.y);
  expect(at.y).toBeLessThan(pier.y);
  await checkMap(page, 'seereise-karte-1');
  await checkBoat(page, 'seereise-klein');

  // Die Seite im Reisetagebuch gibt es schon, die Postkarte kommt mit der Ankunft.
  await page.getByTestId('journal-button').click();
  await expect(journal(page)).toHaveAttribute('data-stop', pier.id);
  await expect(page.getByTestId('journal-at-sea')).toBeVisible();
  await expect(page.getByTestId('postcard')).toHaveCount(0);
  await openTab(page, 'Home');

  await openDay([a], 2);
  await expect(boatOn(page)).toHaveAttribute('data-stop', pier.id);
  await expect(page.getByTestId('progress')).toContainText(`Stop 1 of ${stops.length} · ${pier.name}`);
  await page.getByTestId('postcard-hint').click();
  await expect(page.getByTestId('postcard')).toContainText(pier.postcard.text);
  // Auf der Briefmarke steht das Boot, nicht der Bus.
  await expect(page.getByTestId('postcard').locator('.stamp .sail')).toHaveCount(1);
  await expect(page.getByTestId('postcard').locator('.stamp .window')).toHaveCount(0);
  await checkScreen(page, 'seereise-postkarte');
});

test('zwei Ansichten: mit dem Schalter, mit der Luke – und wer ein Stück aufstellt, landet von selbst in der richtigen', async ({ browser }) => {
  const { a, b } = await setOut(browser, 4);
  const [chooser, placer] = voyage.build.firstChooser === 'a' ? [a, b] : [b, a];
  const { page } = placer;
  await arrived(page, 'deck');
  await page.getByRole('button', { name: 'Go below deck' }).click();
  await arrived(page, 'below');
  await expect(side(page, 'Below deck')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Go up on deck' }).click();
  await arrived(page, 'deck');

  // Der dritte Tag brachte einen Bauzug: Die Texte sprechen vom Boot.
  await openTab(chooser.page, 'Today');
  await expect(chooser.page.getByRole('button', { name: 'Go to the boat' })).toBeVisible();
  await openTab(chooser.page, 'Home');
  await expect(moveCard(chooser.page)).toContainText('Choose a piece for the boat.');
  // Ein Stück, das unter Deck gehört, wenn eines dabei ist; sonst steht das Boot dafür unter Deck, und es geht hinauf.
  const kinds = new Map(voyage.rooms.flatMap((room) => room.spots.map((spot) => [spot.kind, room.view!] as const)));
  const offer = await chooser.page.getByRole('radio').evaluateAll((all) => all.map((element) => element.getAttribute('data-piece') ?? ''));
  const home = (id: string) => kinds.get(voyage.pieces.find((piece) => piece.id === id)!.fits[0]!)!;
  const pieceId = offer.find((id) => home(id) === 'below') ?? offer[0]!;
  await chooser.page.locator(`[role="radio"][data-piece="${pieceId}"]`).click();
  await chooser.page.getByRole('button', { name: /^Choose the / }).click();
  await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'wait-place');

  await look(page, home(pieceId) === 'below' ? 'On deck' : 'Below deck');
  await catchUp(page);
  await expect(moveCard(page)).toHaveAttribute('data-kind', 'place');
  await page.getByRole('button', { name: 'Find a spot' }).click();
  await arrived(page, home(pieceId));
  await checkScreen(page, 'seereise-platz-suchen');
  const spotId = await placeFirst(page, pieceId);
  expect(viewOf(spotId)).toBe(home(pieceId));
  await catchUp(chooser.page);
  await look(chooser.page, viewOf(spotId) === 'deck' ? 'On deck' : 'Below deck');
  await expect(pieceInHouse(chooser.page, pieceId)).toHaveAttribute('data-spot', spotId);

  // Angetippt nennt es seinen Namen. Es steht mitten in der Werft und lässt sich weiter umstellen; wächst das Boot, bleibt es stehen.
  await scene(page).locator(`button.piece[data-spot="${spotId}"]`).click();
  await expect(page.getByTestId('piece-bar').getByRole('button', { name: 'Move' })).toBeVisible();
  await page.getByTestId('piece-bar').getByRole('button', { name: 'Done' }).click();
  await openDay([a, b], 5);
  await look(page, viewOf(spotId) === 'deck' ? 'On deck' : 'Below deck');
  await expect(scene(page)).toHaveAttribute('data-size', '800');
  await expect(pieceInHouse(page, pieceId)).toHaveAttribute('data-spot', spotId);
});

test('im Auftakt legt das Boot ab: Es gleitet nach rechts aus dem Bild, der Knopf sagt "Cast off"', async ({ browser }) => {
  const { page } = (await voyageMorning(browser)).a;
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(openingScene(page)).toContainText(voyage.title);
  await checkScreen(page, 'seereise-auftakt');
  await recordMotion(page);
  await openingScene(page).getByRole('button', { name: voyage.opening!.button! }).click();
  await expect(openingScene(page)).toHaveCount(0, { timeout: timeLimit(10_000) });
  expect((await motions(page)).some((motion) => motion.ms > 1500)).toBe(true);
});

test('der Wechsel fährt wie über eine Leiter hinab, mit „Bewegung reduzieren“ steht die andere Ansicht gleich da', async ({ browser }) => {
  const { a, b } = await setOut(browser);
  for (const { page } of [a, b]) await recordMotion(page);
  await b.page.emulateMedia({ reducedMotion: 'reduce' });
  for (const { page } of [a, b]) {
    await look(page, 'Below deck');
    await expect(scene(page).getByRole('button', { name: 'Go up on deck' })).toBeVisible();
  }
  expect((await motions(a.page)).filter((motion) => motion.ms > 400).length).toBeGreaterThanOrEqual(2);
  expect(await motions(b.page)).toEqual([]);
});

test('Werft: Jede Aufgabe bringt die Baustelle einen Schritt weiter, in beiden Ansichten', async ({ browser }) => {
  const { a } = await setOut(browser, 7);
  const { page } = a;
  await expect(scene(page)).toHaveAttribute('data-size', '800');
  await expect(boatOn(page)).toHaveAttribute('data-stop', 'crossing');
  await expect(hint(page)).toHaveCount(0);

  const seen: string[] = [];
  for (const [i, step] of shipwright.steps.entries()) {
    await openDay([a], step.from);
    await expect(boatOn(page)).toHaveAttribute('data-stop', wharf.id);
    await expect(scene(page)).toHaveAttribute('data-step', String(step.from));
    // Die Baustelle ist gleich im Bild, ohne dass jemand danach wischt.
    await scene(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await expect(board(page)).toBeInViewport({ ratio: 1 });
    for (const view of ['On deck', 'Below deck'] as const) {
      await look(page, view);
      await expect(board(page)).toHaveText(step.board.text);
      const parts = await scene(page).locator('[data-part]').evaluateAll((all) => all.map((element) => element.getAttribute('data-part')));
      expect(parts.length, `${view}, Aufgabe ${step.from}`).toBeGreaterThan(0);
      seen.push(`${view}: ${parts.join(' ')}`);
    }
    await checkBoat(page, `seereise-werft-${i + 1}`);
  }
  // Jeder Schritt sieht in beiden Ansichten anders aus.
  expect(new Set(seen).size).toBe(seen.length);
});

test('die Begegnung am Steg steht einmal als Hinweis auf Home, danach im Reisetagebuch', async ({ browser }) => {
  const { a, b } = await setOut(browser, 8);
  const { page } = a;
  await hint(page).scrollIntoViewIfNeeded();
  await expect(hint(page)).toHaveText(shipwright.meeting.hint);
  await checkScreen(page, 'seereise-begegnung-hinweis');
  await hint(page).click();
  await expect(page.getByTestId('meeting')).toHaveText(shipwright.meeting.text);
  await checkScreen(page, 'seereise-begegnung');
  await page.getByRole('dialog').getByRole('button', { name: /close/i }).click();
  // Gelesen ist gelesen, auch am nächsten Tag und nach dem Neuladen; das andere Gerät hat sie noch vor sich.
  await expect(hint(page)).toHaveCount(0);
  await openDay([a, b], 9);
  await expect(hint(page)).toHaveCount(0);
  await expect(hint(b.page)).toHaveText(shipwright.meeting.hint);
  await page.reload();
  await expect(scene(page)).toBeVisible();
  await expect(hint(page)).toHaveCount(0);

  await page.getByTestId('journal-button').click();
  await expect(journal(page)).toHaveAttribute('data-stop', wharf.id);
  await expect(page.getByTestId('journal-meeting')).toContainText(shipwright.meeting.title);
  await expect(page.getByTestId('journal-meeting')).toContainText(shipwright.meeting.text);
  await page.getByTestId('journal-meeting').scrollIntoViewIfNeeded();
  await checkScreen(page, 'seereise-begegnung-tagebuch');
  // Ist das Boot weitergefahren, wartet am Steg niemand mehr, auch wenn der Hinweis nie angetippt wurde.
  await openDay([b], 11);
  await expect(hint(b.page)).toHaveCount(0);
});

test('nach der Werft ist es die Yacht: drei Bildschirme zum Wischen, die Baustelle ist weg', async ({ browser }) => {
  const { a } = await setOut(browser, 11);
  const { page } = a;
  await expect(scene(page)).toHaveAttribute('data-size', '1200');
  await expect(board(page)).toHaveCount(0);
  await expect(scene(page).locator('[data-part]')).toHaveCount(0);
  await checkBoat(page, 'seereise-yacht');
  // Sie lässt sich wischen; ganz rechts liegt der Bug.
  await page.getByRole('button', { name: 'Scroll the boat right' }).click();
  await expect(page.getByRole('button', { name: 'Scroll the boat left' })).toBeVisible();
});

test('Kurswahl: Vorher stehen beide Inseln auf der Karte. Sie sind sich nicht einig, der Kapitän entscheidet, und alles gehört zur gewählten Insel', async ({ browser }) => {
  const { a, b } = await setOut(browser, 2);
  for (const { page } of [a, b]) {
    await expect(stop(page, island.id)).toHaveText(`${island.name}?`);
    await expect(stop(page, reef.id)).toHaveText(`${reef.name}?`);
  }
  await checkMap(a.page, 'seereise-karte-wahl');

  await chooseReef(a, b);
  for (const { page } of [a, b]) {
    await openTab(page, 'Today');
    await expect(page.getByTestId('course')).toHaveText(`You could not agree, and this time Bao is the captain. Course set for ${reef.name}.`);
  }
  await a.page.getByTestId('course').scrollIntoViewIfNeeded();
  await checkScreen(a.page, 'seereise-kurs-today');
  for (const { page } of [a, b]) {
    await openTab(page, 'Home');
    await expect(stop(page, reef.id)).toHaveText(`Next: ${reef.name}`);
    await expect(stop(page, island.id)).toHaveAttribute('data-state', 'missed');
    await expect(stop(page, island.id)).toContainText('One for next time');
    await expect(stop(page, island.id).getByRole('button')).toHaveCount(0);
  }
  await checkMap(a.page, 'seereise-karte-gewaehlt');

  // Auf dem Weg dorthin, dann dort: Landschaft, Postkarte, Aufgabe und Szene sind die des Riffs.
  await openDay([a, b], 3);
  await expect(a.page.getByTestId('progress')).toContainText(`on the way to ${reef.name}`);
  // Um das Land herum: Das Boot ist weit südlich beider Halte.
  expect((await shipSpot(a.page)).y).toBeGreaterThan(Math.max(pier.y, reef.y) + 60);
  await checkMap(a.page, 'seereise-karte-umweg');
  await openDay([a, b], 4);
  const [taskId, texts] = Object.entries(reef.instead!.tasks!)[0]!;
  for (const { page } of [a, b]) {
    await expect(boatOn(page)).toHaveAttribute('data-stop', reef.id);
    await expect(page.getByTestId('postcard-hint')).toContainText(reef.name);
  }
  expect(voyage.taskOrder[3]).toBe(taskId);
  await openTab(a.page, 'Today');
  await expect(taskCard(a.page)).toContainText(texts.prompt!);
  await openTab(a.page, 'Home');
  await expect(a.page.getByTestId('meeting-hint')).toHaveText(carpenter.meeting.hint);

  await a.page.getByTestId('journal-button').click();
  await expect(journal(a.page)).toHaveAttribute('data-stop', reef.id);
  await expect(a.page.getByTestId('postcard')).toContainText(reef.name);
  await a.page.getByTestId('journal-prev').click();
  await expect(a.page.getByTestId('journal-course')).toContainText(`Course set for ${reef.name}.`);
});

test('nach dem Ende der Seereise bleibt alles anzuschauen: Kurs, Boot und Tagebuch gehören zum Riff, nichts lässt sich mehr umstellen', async ({ browser }) => {
  const { a, b } = await setOut(browser, 2);
  await chooseReef(a, b);
  await finishChapter(a);
  await daysLater([a, b], realChapterCount() + 4);
  const { page } = b;
  await page.reload();
  await catchUp(page);
  await openTab(page, 'Home');
  const door = page.getByTestId('past-chapter').filter({ hasText: voyage.title });
  await expect(door).toContainText('Our voyage together');
  await door.click();
  await expect(stop(page, reef.id)).toHaveAttribute('data-state', 'visited');
  await expect(stop(page, island.id)).toHaveAttribute('data-state', 'missed');
  await checkMap(page, 'seereise-karte-ende');
  await expect(boatOn(page)).toHaveAttribute('data-stop', home.id);
  await expect(scene(page)).toHaveAttribute('data-size', '1200');
  await expect(scene(page)).not.toHaveAttribute('data-step', /./);
  await checkBoat(page, 'seereise-ende');
  await scene(page).locator('button.piece').first().click();
  await expect(page.getByTestId('piece-bar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move' })).toHaveCount(0);
  await stop(page, reef.id).getByRole('button').click();
  await expect(journal(page)).toHaveAttribute('data-stop', reef.id);
  const told = await journal(page).innerText();
  expect(told).toContain(reef.instead!.scene!.title!);
  expect(told).toContain(carpenter.meeting.title);
  expect(told).not.toContain(island.name);
});

for (const [name, day] of [['klein', 1], ['werft', 4], ['yacht', 12]] as const) {
  test(`Sichtprüfung des Boots bei 375 × 667 und im Querformat: ${name}`, async ({ browser }) => {
    const { a } = await setOut(browser);
    const { page } = a;
    if (day > 1) await openDay([a], day);
    await page.setViewportSize({ width: 375, height: 667 });
    await checkBoat(page, `seereise-${name}-375`);
    await expectTagsReadable(page, `${name} bei 375 px`);
    await landscape(page);
    await checkBoat(page, `seereise-${name}-quer`, SAFE_AREA_LANDSCAPE);
    // Zu beiden Seiten geht die Landschaft bis an den Rand weiter, auch unter der Dynamic Island.
    const edges = await scene(page).evaluate((element) => {
      const box = element.querySelector('.scenery')!.getBoundingClientRect();
      return { left: box.left, right: box.right, width: innerWidth, clipped: getComputedStyle(element).overflowX };
    });
    expect(edges.clipped).toBe('visible');
    expect(edges.left).toBeLessThanOrEqual(0);
    if (name === 'klein') expect(edges.right).toBeGreaterThanOrEqual(edges.width);
  });
}
