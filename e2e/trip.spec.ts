// Die Reise auf Home – gegen den Build mit Testkapitel (Projekt "webkit-chapters", nur Tests, nie veröffentlicht):
// Die Test-Reise "Test Trip" (hinter den echten Kapiteln, Präfix t3-) ist eine Reise mit zwölf Halten zu je zwei Aufgaben,
// einem Bauzug jede dritte Aufgabe und Bus, Karten und Zeichnungen der echten Reise aus content/chapter-2. Erwartet wird,
// was die Inhalte sagen, nicht feste Namen.
import { expect, type Page, test } from '@playwright/test';
import { busSize, TRIP } from '../shared/content-schema.ts';
import {
  closePhones,
  daysLater,
  finishChapter,
  motions,
  moveCard,
  openTab,
  openTask,
  type Phone,
  pieceInHouse,
  recordMotion,
  refresh,
  returnToApp,
  SAFE_AREA_LANDSCAPE,
  testRoute,
  tripChapter,
  tripStartDay,
} from './phones.ts';
import { nameInText } from '../src/lib/trip.ts';
import { checkScreen } from './screen-checks.ts';
import { testChapters } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

test.afterEach(closePhones);

// Ausdrücklich die Test-Reise (Präfix t3-), nicht die echte Reise aus content/: Sie hat kurze Halte, die sich schnell spielen lassen.
const { trip } = testChapters();
const stops = trip.route.stops;
const maps = trip.route.maps;
/** Die erste Aufgabe des Halts `index`: Mit ihr kommt das Paar dort an. */
const firstTaskOf = (index: number): string => trip.taskOrder[trip.milestones[index - 1] ?? 0]!;
const stopOnLastMap = stops.findIndex((stop) => stop.map === maps.at(-1)!.id);
/** Der letzte Halt, der noch auf der ersten Karte liegt (vor der Überfahrt). */
const lastBeforeCrossing = stopOnLastMap - 1;
const [first, second] = [stops[0]!, stops[1]!];
/** Wie viele Bildschirmbreiten (Spalten) der Bus misst. */
const busCols = busSize(trip.rooms).width / TRIP.minBusWidth;
/** Breiter wird eine Spalte nie: höchstens 520 px, wie ein Hausraum. */
const MAX_COLUMN = 520;

const map = (page: Page) => page.getByTestId('trip-map');
const stop = (page: Page, id: string) => page.locator(`[data-testid="stop"][data-stop="${id}"]`);
const bus = (page: Page) => page.getByTestId('bus');
const ferry = (page: Page) => page.getByTestId('ferry');
const pan = (page: Page) => page.getByTestId('bus-pan');
const nudge = (page: Page, side: 'left' | 'right') => page.getByRole('button', { name: `Scroll the bus ${side}` });
/** Wo der Wischbereich steht: Rollstand, sichtbare Breite, ganze Breite. */
const panState = (page: Page) => pan(page).evaluate((element) => ({ left: element.scrollLeft, view: element.clientWidth, full: element.scrollWidth }));
/** Wartet, bis das sanfte Rollen steht. */
async function settled(page: Page): Promise<{ left: number; view: number; full: number }> {
  let last = await panState(page);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(80);
    const now = await panState(page);
    if (now.left === last.left) return now;
    last = now;
  }
  return last;
}
const scrollPan = (page: Page, left: number) => pan(page).evaluate((element, to) => element.scrollTo({ left: to, behavior: 'instant' }), left);

/** Home der Reise, auf dem Server unterwegs weitergespielt. */
async function homeAt(phones: Phone[], taskId: string): Promise<void> {
  await openTask(phones, taskId);
  for (const { page } of phones) await openTab(page, 'Home');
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

/** Kein waagerechtes Rollen, weder auf der Seite noch im Inhaltsbereich. */
async function expectNoSideScroll(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), where).toBeLessThanOrEqual(0);
  expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth), `${where} im Inhaltsbereich`).toBeLessThanOrEqual(0);
}

/**
 * Jedes Namensschild der Karte liegt ganz auf ihr, ist mindestens 15 px groß – ohne Zoomen lesbar – und verdeckt
 * weder ein anderes Schild noch einen Punkt – auch nicht den eigenen (am Rand eingerückt könnte es unter ihn rutschen).
 */
async function expectTagsReadable(page: Page, where: string): Promise<void> {
  // Die Schilder ordnen sich nach einer Änderung der Breite erst im nächsten Bild neu: abwarten, bis es steht.
  const measure = () => map(page).evaluate((chart) => {
    const box = chart.getBoundingClientRect();
    const hits = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const tags = [...chart.querySelectorAll<HTMLElement>('.tag')];
    return tags.flatMap((tag, i) => {
      const rect = tag.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(tag).fontSize);
      const found: string[] = [];
      if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5) found.push(`${tag.textContent} ragt seitlich hinaus`);
      if (size < 15) found.push(`${tag.textContent} ist nur ${size}px groß`);
      for (const other of tags.slice(i + 1)) if (hits(rect, other.getBoundingClientRect())) found.push(`${tag.textContent} überdeckt ${other.textContent}`);
      const mine = tag.closest('[data-testid="stop"]');
      // Das Schild steht bei seinem Punkt: höchstens 18 px neben dessen Mitte (es beginnt 15–17 px daneben).
      const own = mine?.querySelector('.dot')?.getBoundingClientRect();
      if (own) {
        const [x, y] = [own.left + own.width / 2, own.top + own.height / 2];
        if (x < rect.left - 18 || x > rect.right + 18 || y < rect.top - 18 || y > rect.bottom + 18) found.push(`${tag.textContent} steht nicht bei seinem Punkt`);
      }
      for (const stop of chart.querySelectorAll<HTMLElement>('[data-testid="stop"]')) {
        const dot = stop.querySelector('.dot');
        if (!dot || !hits(rect, dot.getBoundingClientRect())) continue;
        found.push(stop === mine ? `${tag.textContent} verdeckt den eigenen Punkt` : `${tag.textContent} verdeckt den Punkt von ${stop.dataset.stop}`);
      }
      return found;
    });
  });
  await expect.poll(measure, { message: `${where}: Namen auf der Karte` }).toEqual([]);
}

/**
 * Die Tippflächen erreichter Halte sind Kreise von 44 px, die sich nicht überdecken, und ein Tippen darauf trifft den
 * Halt selbst – nicht den Platzhalter eines Nachbarn, der noch nicht erreicht ist. Abgetastet wird, was an Punkten
 * auf einem Ring knapp innerhalb der Tippfläche tatsächlich oben liegt.
 */
async function expectStopsTappable(page: Page, where: string): Promise<void> {
  const problems = await map(page).evaluate((chart) => {
    const found: string[] = [];
    const main = document.querySelector('main')!;
    const buttons = [...chart.querySelectorAll<HTMLElement>('[data-testid="stop"] button.hit')];
    const idOf = (element: Element) => (element.closest('[data-testid="stop"]') as HTMLElement | null)?.dataset.stop ?? '?';
    const centers = buttons.map((button) => {
      const r = button.getBoundingClientRect();
      return { id: idOf(button), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    for (const [i, one] of centers.entries()) {
      for (const two of centers.slice(i + 1)) {
        const gap = Math.hypot(one.x - two.x, one.y - two.y);
        if (gap < 44 - 0.5) found.push(`${one.id} und ${two.id} liegen nur ${gap.toFixed(1)} px auseinander`);
      }
    }
    for (const button of buttons) {
      // Den Halt in die Mitte des Inhaltsbereichs rollen (nur den Inhaltsbereich: Die Karte selbst rollt nicht).
      const before = button.getBoundingClientRect();
      const frame = main.getBoundingClientRect();
      main.scrollTop += before.top + before.height / 2 - (frame.top + frame.height / 2);
      const r = button.getBoundingClientRect();
      const [cx, cy, radius] = [r.left + r.width / 2, r.top + r.height / 2, r.width / 2 - 1.5];
      const points = [[cx, cy], ...Array.from({ length: 16 }, (_, k) => [cx + radius * Math.cos((k * Math.PI) / 8), cy + radius * Math.sin((k * Math.PI) / 8)])];
      for (const [x, y] of points) {
        const top = document.elementFromPoint(x!, y!);
        if (top?.closest('button') === button) continue;
        found.push(`${idOf(button)}: bei (${Math.round(x! - cx)}, ${Math.round(y! - cy)}) liegt <${top?.tagName.toLowerCase()} class="${top?.getAttribute('class') ?? ''}"> von ${top ? idOf(top) : '-'}`);
      }
    }
    return found;
  });
  expect(problems, `${where}: Tippflächen der Halte`).toEqual([]);
}

/** Eine doppelte id im DOM würde Zeichnungen ineinander greifen lassen. */
async function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
}

const journal = (page: Page) => page.getByTestId('journal');

/** Die Bildschirme der Sichtprüfung: Kopf, Karte und Bus, je mit Rändern und Tap-Zielen. */
async function checkHome(page: Page, name: string, area?: Parameters<typeof checkScreen>[2]): Promise<void> {
  await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await checkScreen(page, `${name}-top`, area);
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, `${name}-map`, area);
  await bus(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, `${name}-bus`, area);
  // Auch das andere Ende des Busses, falls er sich wischen lässt.
  const before = await panState(page);
  if (before.full > before.view + 1) {
    await scrollPan(page, before.full);
    await checkScreen(page, `${name}-bus-end`, area);
    await scrollPan(page, 0);
  }
  await expectNoSideScroll(page, name);
}

test('Home am Start der Reise: Karte mit allen Halten, nur der erste erreicht, Bus mit Postkarte – ohne Haus und Laternen', async ({ browser }) => {
  // Allein rund 13 s; im vollen Lauf neben den anderen Projekten bis zum Vierfachen (einmal über 60 s gemessen).
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await tripChapter(browser);
  const { page } = a;

  await expect(page.getByText(`Chapter ${trip.number}`, { exact: true })).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText(`Stop 1 of ${stops.length} · ${first.name} · next gift after task ${trip.milestones[0]}`);

  // Alle Halte sind da; nur der erste ist erreicht, der zweite ist angekündigt, alle übrigen sind ein Punkt ohne Namen.
  await expect(map(page)).toBeVisible();
  await expect(page.getByTestId('stop')).toHaveCount(stops.length);
  await expect(stop(page, first.id)).toHaveAttribute('data-state', 'here');
  await expect(stop(page, second.id)).toHaveAttribute('data-state', 'next');
  await expect(stop(page, second.id)).toHaveText(`Next: ${second.name}`);
  // In einem Zug gemessen (je Halt drei Abfragen wären unter Last zu langsam): Zustand, Text und – auch nicht versteckt
  // im DOM – keine Vorlesehilfe oder Beschriftung.
  const ahead = stops.slice(2).map((later) => later.id);
  const unknown = () =>
    page.evaluate(
      (ids) =>
        ids.map((id) => {
          const element = document.querySelector<HTMLElement>(`[data-testid="stop"][data-stop="${id}"]`);
          return { id, state: element?.dataset.state ?? null, text: element ? (element.textContent ?? '').replace(/\s+/g, ' ').trim() : null, labels: element?.querySelectorAll('[aria-label]').length ?? null };
        }),
      ahead,
    );
  await expect.poll(unknown).toEqual(ahead.map((id) => ({ id, state: 'ahead', text: '', labels: 0 })));
  // Die Überraschung bleibt auch im Text der Seite: keiner der kommenden Namen steht irgendwo.
  const text = await page.locator('main').innerText();
  for (const later of stops.slice(2)) expect(text, `${later.name} steht vor der Ankunft im Text`).not.toContain(later.name);

  // Nur der erreichte Halt ist ein Knopf (Tippfläche mindestens 44 px).
  const hits = map(page).getByRole('button');
  await expect(hits).toHaveCount(1);
  await expect(hits).toHaveAccessibleName(`Open the journal: ${first.name}`);
  const size = await hits.boundingBox();
  expect(size!.width).toBeGreaterThanOrEqual(44);
  expect(size!.height).toBeGreaterThanOrEqual(44);

  // Das Schiff liegt, wo die Reise beginnt; der Bus steht am ersten Halt.
  await expect(ferry(page)).toHaveAttribute('data-side', 'from');
  await expect(bus(page)).toHaveAttribute('data-stop', first.id);
  await expect(page.getByTestId('postcard-hint')).toHaveText(`A postcard from ${first.name}`);
  await expect(page.getByTestId('journal-button')).toBeVisible();

  // Keine Laternen, kein Dach, keine Galerie, kein Sockel, kein Garten.
  for (const gone of ['.lanterns', '.crown', '.gallery', '.plinth', '.yard', '.evening']) await expect(page.locator(gone), gone).toHaveCount(0);
  // Der Bus hat Räume, ohne Fugen übereinander.
  const rooms = bus(page).locator('[data-room]');
  await expect(rooms).toHaveCount(trip.rooms.length);
  const boxes = await rooms.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
  for (let i = 1; i < boxes.length; i++) expect(Math.abs(boxes[i]!.top - boxes[i - 1]!.bottom), `Fuge vor Raum ${i}`).toBeLessThan(0.75);

  // Jede id kommt nur einmal im DOM vor.
  const duplicates = await page.evaluate(() => {
    const seen = new Set<string>();
    return [...document.querySelectorAll('[id]')].flatMap((element) => (seen.size === seen.add(element.id).size ? [element.id] : []));
  });
  expect(duplicates).toEqual([]);

  // Der Hinweis auf die Postkarte, ein erreichter Halt und der Knopf öffnen das Tagebuch; der Reiter Home führt zurück.
  await page.getByTestId('postcard-hint').click();
  await expect(map(page)).toHaveCount(0);
  // Aufgeschlagen ist die Seite des Halts, von dem die Postkarte kommt – mit ihr.
  await expect(journal(page)).toHaveAttribute('data-stop', first.id);
  await expect(page.getByTestId('postcard')).toContainText(first.postcard.text);
  await openTab(page, 'Home');
  await expect(map(page)).toBeVisible();
  // Gesehen ist gesehen: Auf diesem Gerät kündigt Home die Postkarte nicht mehr an – auch nicht nach dem Neuladen,
  // der Merker liegt in den Einstellungen des Geräts (IndexedDB). Das andere Gerät hat sie noch nicht gesehen.
  await expect(page.getByTestId('postcard-hint')).toHaveCount(0);
  await page.reload();
  await expect(map(page)).toBeVisible();
  await expect(page.getByTestId('journal-button')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.getByTestId('postcard-hint')).toHaveCount(0);
  await returnToApp(b.page);
  await expect(b.page.getByTestId('postcard-hint')).toHaveText(`A postcard from ${first.name}`);

  await hits.click();
  await expect(map(page)).toHaveCount(0);
  await expect(journal(page)).toHaveAttribute('data-stop', first.id);
  await expect(page.getByTestId('postcard')).toHaveCount(1);
  await openTab(page, 'Home');
  // Der Knopf schlägt den Halt auf, an dem das Paar gerade ist.
  await page.getByTestId('journal-button').click();
  await expect(map(page)).toHaveCount(0);
  await expect(journal(page)).toHaveAttribute('data-stop', first.id);
  await expect(page.getByTestId('postcard')).toHaveCount(1);
});

test('Ankunft an einem Halt: die Karte rückt weiter, die Landschaft hinter dem Bus blendet über', async ({ browser }) => {
  const { a, b } = await tripChapter(browser);
  await recordMotion(a.page);
  await recordMotion(b.page);
  // Das Gerät von b meldet "Bewegung reduzieren": Dort bleibt alles still.
  await b.page.emulateMedia({ reducedMotion: 'reduce' });
  const scenery = (page: Page) => bus(page).locator('.scenery svg');
  const before = await scenery(a.page).innerHTML();

  // Beide bleiben auf Home, der Stand kommt beim Abgleich: So lebt dasselbe Bild weiter und die Landschaft blendet über.
  await testRoute(a, 'open-task', `&task=${firstTaskOf(1)}`);
  for (const { page } of [a, b]) await returnToApp(page);
  await expect(bus(a.page)).toHaveAttribute('data-stop', second.id);
  await expect(bus(b.page)).toHaveAttribute('data-stop', second.id);

  await expect(stop(a.page, first.id)).toHaveAttribute('data-state', 'visited');
  await expect(stop(a.page, second.id)).toHaveAttribute('data-state', 'here');
  await expect(stop(a.page, stops[2]!.id)).toHaveAttribute('data-state', 'next');
  await expect(stop(a.page, stops[2]!.id)).toHaveText(`Next: ${stops[2]!.name}`);
  await expect(stop(a.page, stops[3]!.id)).toHaveText('');
  await expect(a.page.getByTestId('progress')).toContainText(`Stop 2 of ${stops.length}`);
  await expect(a.page.getByTestId('progress')).toContainText(second.name);
  await expect(a.page.getByTestId('postcard-hint')).toHaveText(`A postcard from ${nameInText(second)}`);
  // Besuchte Halte tragen ihren Namen und sind Knöpfe, auch der erste, an dem sie nicht mehr sind.
  await expect(map(a.page).getByRole('button')).toHaveCount(2);
  await expect(stop(a.page, first.id)).toHaveText(first.name);

  // Die Landschaft ist eine andere – und nur eine liegt da, wenn das Überblenden vorbei ist.
  await expect(scenery(a.page)).toHaveCount(1);
  expect(await scenery(a.page).innerHTML()).not.toBe(before);
  expect(await stop(b.page, second.id).getAttribute('data-state')).toBe('here');

  // Das Überblenden lief auf a und blieb auf b aus (Bewegung reduzieren).
  const blends = async (page: Page) => (await motions(page)).filter((motion) => !motion.screen && motion.piece === null && motion.ms >= 800).length;
  expect(await blends(a.page)).toBeGreaterThan(0);
  expect(await blends(b.page)).toBe(0);
});

test('Überfahrt: das Schiff liegt bis zum ersten Halt auf der Karte darunter bei "from", danach bei "to"', async ({ browser }) => {
  const { a, b } = await tripChapter(browser);
  const lastEurope = stops[lastBeforeCrossing]!;
  const firstAsia = stops[stopOnLastMap]!;

  await homeAt([a, b], firstTaskOf(lastBeforeCrossing));
  await expect(stop(a.page, lastEurope.id)).toHaveAttribute('data-state', 'here');
  await expect(stop(a.page, firstAsia.id)).toHaveAttribute('data-state', 'next');
  await expect(ferry(a.page)).toHaveAttribute('data-side', 'from');

  await homeAt([a, b], firstTaskOf(stopOnLastMap));
  for (const { page } of [a, b]) {
    await expect(stop(page, firstAsia.id)).toHaveAttribute('data-state', 'here');
    await expect(stop(page, lastEurope.id)).toHaveAttribute('data-state', 'visited');
    await expect(ferry(page)).toHaveAttribute('data-side', 'to');
    await expect(bus(page)).toHaveAttribute('data-stop', firstAsia.id);
  }
});

test('Bauzug im Bus: er kommt erst nach der dritten Aufgabe, die Texte sagen "bus", gesetzt wird innen oder außen', async ({ browser }) => {
  const { a, b } = await tripChapter(browser);
  const every = trip.build.every ?? 1;
  expect(every, 'die Reise baut nicht bei jeder Aufgabe').toBeGreaterThan(1);
  const [chooser, placer] = trip.build.firstChooser === 'a' ? [a, b] : [b, a];

  // Nach zwei erledigten Aufgaben liegt am ersten Meilenstein das Dekostück bereit – ein Bauzug aber noch nicht.
  await homeAt([a, b], trip.taskOrder[every - 1]!);
  await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'deco');
  await chooser.page.getByRole('button', { name: 'Find a spot' }).click();
  const decoSpot = bus(chooser.page).locator('button.target').first();
  await expect(decoSpot).toBeVisible();
  const decoAt = (await decoSpot.getAttribute('data-spot')) ?? '';
  await decoSpot.click();
  await expect(bus(chooser.page).locator(`svg[data-piece][data-spot="${decoAt}"]`)).toHaveCount(1);
  await expect(moveCard(chooser.page)).toHaveCount(0);

  // Mit der dritten kommt der erste Zug.
  await homeAt([a, b], trip.taskOrder[every]!);
  const today = ['', '', 'second', 'third', 'fourth', 'fifth'][every]!;
  await openTab(chooser.page, 'Today');
  await expect(chooser.page.getByText(`Every ${today} finished task brings a new piece for the bus.`)).toBeVisible();
  await expect(chooser.page.getByRole('button', { name: 'Go to the bus' })).toBeVisible();
  await openTab(chooser.page, 'Home');

  await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'choose');
  await expect(moveCard(chooser.page)).toContainText('Choose a piece for the bus.');
  const option = chooser.page.getByRole('radio').first();
  const pieceId = (await option.getAttribute('data-piece')) ?? '';
  const name = (await option.locator('.name').innerText()).toLowerCase();
  await option.click();
  await chooser.page.getByRole('button', { name: `Choose the ${name}` }).click();
  await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'wait-place');

  await returnToApp(placer.page);
  await expect(moveCard(placer.page)).toHaveAttribute('data-kind', 'place');
  await placer.page.getByRole('button', { name: 'Find a spot' }).click();
  await expect(placer.page.getByTestId('placing-bar')).toContainText(`Tap a glowing spot for the ${name}.`);
  // Die leuchtenden Plätze liegen im Bus, in einem seiner Räume.
  const target = bus(placer.page).locator('button.target').first();
  await expect(target).toBeVisible();
  const spotId = (await target.getAttribute('data-spot')) ?? '';
  expect(trip.rooms.some((room) => spotId.startsWith(room.id)), `${spotId} gehört zu einem Raum des Busses`).toBe(true);
  await target.click();

  await expect(pieceInHouse(placer.page, pieceId)).toHaveAttribute('data-spot', spotId);
  await returnToApp(chooser.page);
  await expect(pieceInHouse(chooser.page, pieceId)).toHaveAttribute('data-spot', spotId);
  await expect(bus(chooser.page).locator('svg[data-piece][data-spot]')).toHaveCount(2);
});

test('der Bus ist breiter als der Bildschirm: Er lässt sich wischen, die Knöpfe rollen, die Seite rollt nur senkrecht', async ({ browser }) => {
  expect(busCols, 'der Test-Bus ist breiter als eine Spalte').toBeGreaterThan(1);
  const { a } = await tripChapter(browser);
  const { page } = a;
  await bus(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));

  // So breit wie die Spalten: eine Spalte ist der Bildschirm (höchstens 520 px).
  const start = await panState(page);
  expect(start.full).toBeGreaterThan(start.view);
  expect(Math.abs(start.full - Math.min(start.view, MAX_COLUMN) * busCols)).toBeLessThan(2);
  // Anfangs steht der Bus am linken Ende; es geht nach rechts weiter.
  expect(start.left).toBe(0);
  await expect(nudge(page, 'left')).toHaveCount(0);
  const right = nudge(page, 'right');
  await expect(right).toBeVisible();
  const size = await right.boundingBox();
  expect(size!.width).toBeGreaterThanOrEqual(44);
  expect(size!.height).toBeGreaterThanOrEqual(44);
  await expectNoSideScroll(page, 'Bus am Anfang');

  // Der Knopf rollt um etwa eine Bildschirmbreite, dann gibt es auch den Weg zurück.
  await right.click();
  const moved = await settled(page);
  expect(moved.left).toBeGreaterThan(start.view * 0.5);
  await expect(nudge(page, 'left')).toBeVisible();
  await expectNoSideScroll(page, 'Bus gerollt');

  // Bis ans rechte Ende: dort gibt es keinen Knopf nach rechts mehr.
  for (let i = 0; i < busCols + 2 && (await right.count()) > 0; i++) {
    await right.click();
    await settled(page);
  }
  const end = await settled(page);
  expect(end.left + end.view).toBeGreaterThan(end.full - 5);
  await expect(right).toHaveCount(0);
  await expectNoSideScroll(page, 'Bus am Ende');

  // Und zurück an den Anfang.
  const left = nudge(page, 'left');
  for (let i = 0; i < busCols + 2 && (await left.count()) > 0; i++) {
    await left.click();
    await settled(page);
  }
  expect((await settled(page)).left).toBeLessThan(5);
  await expect(left).toHaveCount(0);

  // Wischen mit dem Finger ist dasselbe Rollen: Auch dann bleiben Seite und Inhaltsbereich unbewegt.
  await scrollPan(page, 200);
  await expect(nudge(page, 'left')).toBeVisible();
  await expectNoSideScroll(page, 'Bus gewischt');
});

test('Platzieren bringt einen leuchtenden Platz ins Bild – auch einen, der anfangs außerhalb des Wischbereichs liegt', async ({ browser }) => {
  const { a, b } = await tripChapter(browser);
  // Wer nicht wählt, stellt das Dekostück vom ersten Meilenstein auf.
  const placer = trip.build.firstChooser === 'a' ? b : a;
  await homeAt([a, b], trip.taskOrder[trip.build.every ?? 1]!);
  const { page } = placer;
  const target = bus(page).locator('button.target').first();
  /** Liegt der Platz ganz im sichtbaren Bereich – im Wischbereich und im Inhaltsbereich der Seite? */
  const inView = () =>
    target.evaluate((element) => {
      const frame = element.closest('[data-testid="bus-pan"]')!.getBoundingClientRect();
      const main = document.querySelector('main')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return box.left >= frame.left - 1 && box.right <= frame.right + 1 && box.top >= main.top - 1 && box.bottom <= main.bottom + 1;
    });

  await page.getByRole('button', { name: 'Find a spot' }).click();
  await expect(target).toBeVisible();
  await expect.poll(inView).toBe(true);
  // Wo im Bus der Platz liegt (von der linken Kante des Busses aus).
  const x = await target.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.left + box.width / 2 - element.closest('.stage')!.getBoundingClientRect().left;
  });
  await page.getByTestId('placing-bar').getByRole('button', { name: 'Cancel' }).click();

  // Der Bereich steht am anderen Ende: Der Platz liegt außerhalb des Bildes ...
  const { full, view } = await panState(page);
  await scrollPan(page, x < full / 2 ? full : 0);
  const away = await settled(page);
  expect(x < away.left || x > away.left + view, 'der Platz liegt außerhalb des sichtbaren Bereichs').toBe(true);

  // ... und das Suchen rollt ihn heran.
  await page.getByRole('button', { name: 'Find a spot' }).click();
  await expect.poll(inView).toBe(true);
  await expect(page.getByTestId('placing-bar')).toBeVisible();
  await target.click();
  await expect(bus(page).locator('svg[data-piece][data-spot]')).toHaveCount(1);
});

test('ist der Bildschirm breiter als der Bus, steht er mittig – die Landschaft läuft zu beiden Seiten weiter', async ({ browser }) => {
  const { a } = await tripChapter(browser);
  const { page } = a;
  // Breiter als der Bus bei voller Spalte, mit etwas Rand.
  await page.setViewportSize({ width: Math.ceil(busCols * MAX_COLUMN) + 240, height: 900 });
  await bus(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));

  const state = await panState(page);
  expect(state.full, 'nichts zu wischen').toBeLessThanOrEqual(state.view + 1);
  await expect(nudge(page, 'left')).toHaveCount(0);
  await expect(nudge(page, 'right')).toHaveCount(0);
  await expectNoSideScroll(page, 'breiter Bildschirm');

  const rects = await bus(page).evaluate((element) => {
    const read = (selector: string) => {
      const box = element.querySelector(selector)!.getBoundingClientRect();
      return { left: box.left, right: box.right };
    };
    return { pan: read('[data-testid="bus-pan"]'), stage: read('.stage'), scenery: read('.scenery') };
  });
  // Mittig: gleich viel Platz links und rechts.
  expect(Math.abs(rects.stage.left - rects.pan.left - (rects.pan.right - rects.stage.right))).toBeLessThan(2);
  expect(rects.stage.left - rects.pan.left).toBeGreaterThan(40);
  // Die Landschaft reicht über jedes Ende des Busses hinaus, so weit wie ihre viewBox es vorsieht.
  const overhang = (TRIP.busLeft / TRIP.minBusWidth) * MAX_COLUMN;
  expect(Math.abs(rects.stage.left - rects.scenery.left - overhang)).toBeLessThan(2);
  expect(Math.abs(rects.scenery.right - rects.stage.right - overhang)).toBeLessThan(2);
});

test('eine abgeschlossene Reise ist nur lesbar: ganze Route gefahren, Bus ohne Umstellen, Weg ins Tagebuch', async ({ browser }) => {
  // Zwölf Seiten Tagebuch mit Sichtprüfung kommen dazu.
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await tripChapter(browser);
  await finishChapter(a);
  await daysLater([a, b], tripStartDay() + 1);
  for (const { page } of [a, b]) await refresh(page);
  const { page } = a;
  await openTab(page, 'Home');
  // Das nächste Kapitel läuft; die Reise liegt hinter uns und lässt sich besuchen.
  await expect(map(page)).toHaveCount(0);
  await page.getByTestId('past-chapter').filter({ hasText: trip.title }).click();
  await expect(map(page)).toBeVisible();

  // Alle Halte sind besucht und tragen ihre Namen; das Schiff ist drüben.
  await expect(page.getByTestId('stop')).toHaveCount(stops.length);
  for (const visited of stops) {
    await expect(stop(page, visited.id)).toHaveAttribute('data-state', 'visited');
    await expect(stop(page, visited.id)).toHaveText(visited.name);
  }
  await expect(map(page).getByRole('button')).toHaveCount(stops.length);
  await expect(ferry(page)).toHaveAttribute('data-side', 'to');
  await expect(page.getByTestId('postcard-hint')).toHaveCount(0);
  // Der Bus steht vor der Landschaft des letzten Halts.
  await expect(bus(page)).toHaveAttribute('data-stop', stops.at(-1)!.id);

  // Nur lesbar: ein angetipptes Stück nennt seinen Namen, "Move" gibt es nicht.
  const piece = page.locator('button.piece[data-spot]').first();
  await piece.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await piece.click();
  await expect(page.getByTestId('piece-bar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move' })).toHaveCount(0);
  await expect(moveCard(page)).toHaveCount(0);

  // Alle zwölf Namen auf einmal: Sichtprüfung, auch auf dem schmalsten iPhone.
  await page.getByRole('button', { name: 'Done' }).click();
  await checkHome(page, 'trip-past');
  await expectTagsReadable(page, 'ganze Reise (440 px)');
  await page.setViewportSize({ width: 375, height: 812 });
  await expectTagsReadable(page, 'ganze Reise (375 px)');
  await checkHome(page, 'trip-past-narrow');
  await page.setViewportSize({ width: 440, height: 956 });

  // Die Tippflächen aller zwölf erreichten Halte, auf beiden Breiten.
  await expectStopsTappable(page, 'ganze Reise (440 px)');
  await page.setViewportSize({ width: 375, height: 812 });
  await expectStopsTappable(page, 'ganze Reise (375 px)');
  await page.setViewportSize({ width: 440, height: 956 });

  // Ins Tagebuch: über den Knopf und über jeden Halt.
  await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await page.getByTestId('journal-button').click();
  await expect(map(page)).toHaveCount(0);
  // Der Knopf schlägt die Seite des letzten Halts auf, an dem die Reise endete.
  await expect(journal(page)).toBeVisible();
  await expect(journal(page)).toHaveAttribute('data-stop', stops.at(-1)!.id);
  await expect(page.getByTestId('postcard')).toContainText(stops.at(-1)!.postcard.text);
  await openTab(page, 'Home');
  await page.getByTestId('past-chapter').filter({ hasText: trip.title }).click();
  await map(page).getByRole('button', { name: `Open the journal: ${first.name}` }).click();
  await expect(map(page)).toHaveCount(0);
  await expect(journal(page)).toHaveAttribute('data-stop', first.id);
  await expect(page.getByTestId('postcard')).toContainText(first.postcard.text);

  // Alle zwölf Seiten nacheinander: Sichtprüfung je Seite, keine doppelte id; nach der letzten geht es nicht weiter.
  for (const [i, here] of stops.entries()) {
    await expect(journal(page)).toHaveAttribute('data-stop', here.id);
    await expect(page.getByTestId('postcard')).toContainText(here.postcard.text);
    await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
    await checkScreen(page, `journal-stop-${i + 1}`);
    expect(await duplicateIds(page), `doppelte ids auf der Seite von ${here.name}`).toEqual([]);
    if (i + 1 < stops.length) await page.getByTestId('journal-next').click();
  }
  await expect(page.getByTestId('journal-next')).toHaveCount(0);
});

test('Sichtprüfung der Reise: 440×956 mit Safe Area, 375 px Breite und im Querformat', async ({ browser }) => {
  test.setTimeout(timeLimit(120_000));
  const { a, b } = await tripChapter(browser);
  const { page } = a;
  await checkHome(page, 'trip-start');
  await expectTagsReadable(page, 'Start (440 px)');

  // Der Bus mit einem offenen Zug (drei Aufgaben sind erledigt) und dem Dekostück vom ersten Meilenstein: Wer nicht wählt,
  // sucht für das Dekostück einen Platz, die leuchtenden Plätze liegen im Bus.
  const placer = trip.build.firstChooser === 'a' ? b : a;
  await homeAt([a, b], trip.taskOrder[trip.build.every ?? 1]!);
  await placer.page.getByRole('button', { name: 'Find a spot' }).click();
  await expect(bus(placer.page).locator('button.target').first()).toBeVisible();
  await checkHome(placer.page, 'trip-placing');
  await placer.page.getByTestId('placing-bar').getByRole('button', { name: 'Cancel' }).click();

  // Der zweite Halt: Schild "Next:", leuchtender Halt, Route zum Teil gefahren.
  await homeAt([a, b], firstTaskOf(2));
  await checkHome(page, 'trip-stop-3');
  await expectTagsReadable(page, 'dritter Halt');

  // Nach der Überfahrt: Schiff in Asien.
  await homeAt([a, b], firstTaskOf(stopOnLastMap));
  await checkHome(page, 'trip-asia');
  await expectTagsReadable(page, 'Asien');

  await page.setViewportSize({ width: 375, height: 812 });
  await checkHome(page, 'trip-narrow');
  await expectTagsReadable(page, '375 px');
  await expectNoSideScroll(page, '375 px');

  await landscape(page);
  await checkHome(page, 'trip-landscape', SAFE_AREA_LANDSCAPE);
  await expectNoSideScroll(page, 'Querformat');
  await expectTagsReadable(page, 'Querformat');

  // Die weichen Ränder des Wischbereichs beginnen am Bildschirmrand und reichen über die Safe Area hinaus –
  // fingen sie erst hinter ihr an, stünde dort eine harte Kante.
  await bus(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const { full, view } = await panState(page);
  await scrollPan(page, (full - view) / 2);
  await expect(nudge(page, 'left')).toBeVisible();
  await expect(nudge(page, 'right')).toBeVisible();
  const edges = await bus(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    const left = element.querySelector('.fade.left')!.getBoundingClientRect();
    const right = element.querySelector('.fade.right')!.getBoundingClientRect();
    return { left: left.left - box.left, right: box.right - right.right, widths: [left.width, right.width], screen: [box.left, window.innerWidth - box.right] };
  });
  expect(edges.screen, 'der Bus reicht von Rand zu Rand').toEqual([0, 0]);
  expect(Math.abs(edges.left), 'linker Rand beginnt am Bildschirmrand').toBeLessThan(0.5);
  expect(Math.abs(edges.right), 'rechter Rand beginnt am Bildschirmrand').toBeLessThan(0.5);
  expect(edges.widths[0]).toBeGreaterThan(SAFE_AREA_LANDSCAPE.left + 40);
  expect(edges.widths[1]).toBeGreaterThan(SAFE_AREA_LANDSCAPE.right + 40);
});

test('Sichtprüfung an allen zwölf Halten: Schilder frei, Tippflächen getrennt, keine doppelte id – bei 440 und 375 px', async ({ browser }) => {
  // Je Halt ein Abgleich und vier Bildschirme; allein rund eine Minute.
  test.setTimeout(timeLimit(300_000));
  const { a } = await tripChapter(browser);
  const { page } = a;
  for (const [i, here] of stops.entries()) {
    // Angekommen: Die erste Aufgabe des Halts ist die laufende.
    await homeAt([a], firstTaskOf(i));
    await expect(bus(page)).toHaveAttribute('data-stop', here.id);
    await expect(stop(page, here.id)).toHaveAttribute('data-state', 'here');
    await checkHome(page, `trip-stop-${i + 1}`);
    expect(await duplicateIds(page), `doppelte ids an Halt ${i + 1}`).toEqual([]);
    await expectTagsReadable(page, `Halt ${i + 1} (440 px)`);
    await expectStopsTappable(page, `Halt ${i + 1} (440 px)`);
    await page.setViewportSize({ width: 375, height: 812 });
    await expectTagsReadable(page, `Halt ${i + 1} (375 px)`);
    await expectStopsTappable(page, `Halt ${i + 1} (375 px)`);
    await page.setViewportSize({ width: 440, height: 956 });
  }
});

test('Umstellen im laufenden Bus: ein Stück zieht auf einen anderen leuchtenden Platz – ein Ziel rechts der Busmitte schneidet den Bus nicht ab', async ({ browser }) => {
  // Bis zu sieben Bauzüge über die Oberfläche; meist genügen einer oder zwei.
  test.setTimeout(timeLimit(240_000));
  const { a, b } = await tripChapter(browser);
  const every = trip.build.every ?? 1;
  const other = (phone: Phone) => (phone === a ? b : a);
  const firstChooser = trip.build.firstChooser === 'a' ? a : b;
  /** Die Plätze in der Reihenfolge des DOM (Räume von oben nach unten, je Raum wie in den Inhalten): Der erste leuchtende wird herangerollt. */
  const spots = trip.rooms.flatMap((room) => room.spots);
  const middle = busSize(trip.rooms).width / 2;
  const rightOfMiddle = (spotId: string) => (spots.find((spot) => spot.id === spotId)?.x ?? 0) > middle;
  const fits = (pieceId: string) => trip.pieces.find((piece) => piece.id === pieceId)?.fits ?? [];
  const firstTarget = (page: Page) => bus(page).locator('button.target').first();
  const placedAt = (page: Page, spotId: string) => bus(page).locator(`button.piece[data-spot="${spotId}"]`);

  /** Wartet, bis Wischbereich und Bus nach dem Heranrollen still stehen; liefert dann beider Rollstand. */
  const rolled = (page: Page) => bus(page).evaluate((element) => [element.querySelector('[data-testid="bus-pan"]')!.scrollLeft, element.querySelector('.world')!.scrollLeft]);
  async function stillRolled(page: Page): Promise<number[]> {
    await page.waitForTimeout(150);
    let last = await rolled(page);
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(100);
      const now = await rolled(page);
      if (now.join() === last.join()) return now;
      last = now;
    }
    return last;
  }

  /**
   * Der erste leuchtende Platz liegt rechts der Busmitte: Gerollt hat nur der Wischbereich, nie der Bus in ihm – und
   * ganz nach links gewischt ist die linke Kante des Busses (Fahrerhaus) wieder zu sehen.
   */
  async function expectWholeBus(page: Page, spotId: string): Promise<void> {
    const [, world] = await stillRolled(page);
    expect(world, `der Bus selbst ist beim Heranrollen von ${spotId} verschoben`).toBe(0);
    await scrollPan(page, 0);
    await settled(page);
    const edges = await bus(page).evaluate((element) => ({
      pan: element.querySelector('[data-testid="bus-pan"]')!.getBoundingClientRect().left,
      stage: element.querySelector('.stage')!.getBoundingClientRect().left,
    }));
    expect(edges.stage, 'ganz links gewischt beginnt der Bus am linken Rand des Wischbereichs').toBeGreaterThanOrEqual(edges.pan - 0.5);
  }

  /** Stellt ein Stück auf den ersten leuchtenden Platz; liegt der rechts der Busmitte, vorher die Prüfung. Liefert, ob es so war. */
  async function placeFirst(page: Page, pieceId: string): Promise<boolean> {
    const target = firstTarget(page);
    await expect(target).toBeVisible();
    const spotId = (await target.getAttribute('data-spot')) ?? '';
    const right = rightOfMiddle(spotId);
    if (right) await expectWholeBus(page, spotId);
    await target.click();
    await expect(pieceInHouse(page, pieceId)).toHaveAttribute('data-spot', spotId);
    return right;
  }

  /** Tippt das Stück an und wählt "Move": Liegt der erste leuchtende Platz rechts der Busmitte, zieht es dorthin um (mit Prüfung); sonst Abbruch. */
  async function moveIfRight(page: Page, pieceId: string): Promise<boolean> {
    const from = (await pieceInHouse(page, pieceId).getAttribute('data-spot')) ?? '';
    await placedAt(page, from).click();
    await page.getByTestId('piece-bar').getByRole('button', { name: 'Move' }).click();
    await expect(page.getByTestId('placing-bar')).toBeVisible();
    const spotId = (await firstTarget(page).count()) > 0 ? await firstTarget(page).getAttribute('data-spot') : null;
    if (spotId && rightOfMiddle(spotId)) return placeFirst(page, pieceId);
    await page.getByTestId('placing-bar').getByRole('button', { name: 'Cancel' }).click();
    await page.getByTestId('piece-bar').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('piece-bar')).toHaveCount(0);
    return false;
  }

  /** Wie viele freie passende Plätze liegen in der Reihenfolge des DOM vor dem ersten rechts der Busmitte? */
  function leftFirst(pieceId: string, taken: Set<string>): number {
    let count = 0;
    for (const spot of spots) {
      if (taken.has(spot.id) || !fits(pieceId).includes(spot.kind)) continue;
      if (spot.x > middle) return count;
      count++;
    }
    return Infinity;
  }

  // Alle Aufgaben bis auf die letzte sind erledigt: Ihre Bauzüge warten, einer nach dem anderen; dazu das Dekostück
  // vom ersten Meilenstein. Das stellt auf, wer im ersten Zug nicht wählt.
  await homeAt([a, b], trip.taskOrder.at(-1)!);
  const deco = trip.pieces.find((piece) => piece.milestone === trip.milestones[0]);
  expect(deco, 'am ersten Meilenstein liegt ein Dekostück').toBeDefined();
  const decoPlacer = other(firstChooser);
  let page = decoPlacer.page;
  await expect(moveCard(page)).toHaveAttribute('data-kind', 'deco');
  await page.getByRole('button', { name: 'Find a spot' }).click();
  let seen = await placeFirst(page, deco!.id);

  // Umstellen: Das Stück antippen, "Move", einen anderen leuchtenden Platz wählen – lieber einen links der Mitte,
  // damit die Plätze links für den Rest des Tests belegt bleiben.
  const from = (await pieceInHouse(page, deco!.id).getAttribute('data-spot')) ?? '';
  await placedAt(page, from).click();
  await expect(page.getByTestId('piece-bar')).toBeVisible();
  await page.getByTestId('piece-bar').getByRole('button', { name: 'Move' }).click();
  await expect(page.getByTestId('placing-bar')).toContainText(`Tap a glowing spot for the ${deco!.name.toLowerCase()}.`);
  const choices = await bus(page).locator('button.target').evaluateAll((list) => list.map((element) => element.getAttribute('data-spot') ?? ''));
  expect(choices, 'der eigene Platz leuchtet nicht').not.toContain(from);
  expect(choices.length).toBeGreaterThan(0);
  const to = choices.filter((spotId) => !rightOfMiddle(spotId)).at(-1) ?? choices.at(-1)!;
  await bus(page).locator(`button.target[data-spot="${to}"]`).click();
  await expect(pieceInHouse(page, deco!.id)).toHaveAttribute('data-spot', to);
  await expect(bus(page).locator(`svg[data-piece][data-spot="${from}"]`)).toHaveCount(0);
  await expect(page.getByTestId('placing-bar')).toHaveCount(0);
  // Der Server hat es bestätigt: Auch das andere Gerät sieht das Stück am neuen Platz.
  await returnToApp(other(decoPlacer).page);
  await expect(pieceInHouse(other(decoPlacer).page, deco!.id)).toHaveAttribute('data-spot', to);

  // Bauzüge, bis der erste leuchtende Platz rechts der Busmitte liegt – beim Platzieren oder beim Umstellen des eben
  // gesetzten Stücks. Gewählt wird jeweils das Stück, dem dafür die wenigsten freien Plätze links fehlen; gesetzt
  // wird auf den ersten leuchtenden Platz. Spätestens im siebten Zug ist es so weit (die Plätze links sind dann belegt).
  const turns = Math.floor((trip.taskOrder.length - 1) / every);
  let chooser = firstChooser;
  for (let n = 1; n <= turns && !seen; n++, chooser = other(chooser)) {
    const placer = other(chooser);
    await returnToApp(chooser.page);
    await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'choose');
    const offer = await chooser.page.getByRole('radio').evaluateAll((list) => list.map((element) => element.getAttribute('data-piece') ?? ''));
    const taken = new Set(await bus(chooser.page).locator('svg[data-piece][data-spot]').evaluateAll((list) => list.map((element) => element.getAttribute('data-spot') ?? '')));
    const pick = [...offer].sort((x, y) => leftFirst(x, taken) - leftFirst(y, taken))[0]!;
    await chooser.page.locator(`[role="radio"][data-piece="${pick}"]`).click();
    await chooser.page.getByRole('button', { name: /^Choose the / }).click();
    await expect(moveCard(chooser.page)).toHaveAttribute('data-kind', 'wait-place');

    page = placer.page;
    await returnToApp(page);
    await expect(moveCard(page)).toHaveAttribute('data-kind', 'place');
    await page.getByRole('button', { name: 'Find a spot' }).click();
    seen = (await placeFirst(page, pick)) || (await moveIfRight(page, pick));
  }
  expect(seen, 'ein erster leuchtender Platz lag rechts der Busmitte').toBe(true);
});
