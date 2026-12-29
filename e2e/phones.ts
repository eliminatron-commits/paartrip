// Gemeinsame Handgriffe der Zwei-Geräte-Tests: je Gerät ein eigener Browser-Kontext mit eigenem Speicher,
// alle gegen den lokal gestarteten Worker.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';
import { dayKey, nextDay } from '../shared/time.ts';
import { realChapterCount } from './test-chapters.ts';
import { timeLimit } from './time-limit.ts';

export interface Phone {
  context: BrowserContext;
  page: Page;
  /** Kopplungscode des Hauses (ohne Bindestrich), sobald das Gerät gekoppelt ist – für die Hilfsrouten des Testservers. */
  code?: string;
  /** Die gestellte Serverzeit dieses Geräts (siehe `setClock`); ohne sie gilt die echte. */
  clock?: string;
}

/** Der lokal gestartete Worker (Port wie in playwright.config.ts und e2e/build-versions.ts). */
export const LOCAL_API = 'http://localhost:8788';

/** Der Worker des laufenden Tests: das Projekt mit dem Testkapitel (playwright.config.ts) hat seinen eigenen. */
export function localApi(): string {
  const api = test.info().project.metadata.api as unknown;
  return typeof api === 'string' ? api : LOCAL_API;
}

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Safe Area der großen iPhones im Hochformat: oben Uhr und Dynamic Island, unten der Home-Indikator. */
export const SAFE_AREA: SafeArea = { top: 59, right: 0, bottom: 34, left: 0 };
/** Im Querformat liegen Dynamic Island und Rundungen an den Seiten, der Home-Indikator unten. */
export const SAFE_AREA_LANDSCAPE: SafeArea = { top: 0, right: 59, bottom: 21, left: 59 };

export interface PhoneOptions {
  /** Stellt die Ränder eines echten iPhones nach. */
  safeArea?: SafeArea;
  /** Gestellte Serverzeit von Anfang an (siehe `setClock`). */
  now?: string;
  /**
   * Der Auftakt eines Kapitels (Kapitel 2) bleibt stehen, bis der Test selbst auf "Let's go" tippt. Ohne diese Angabe geht
   * `refresh` an ihm vorbei, wenn der Abgleich das Kapitel bringt – für Tests, denen es um etwas anderes geht.
   */
  keepOpening?: boolean;
  /**
   * Die App kommt aus einem anderen Build (Ordner unter dist-e2e/), unter derselben Adresse – so steht eine ältere App neben
   * dem Worker dieses Projekts. Ohne Service Worker, denn an ihm vorbei ließe sich die Auslieferung nicht umleiten.
   */
  build?: string;
}

/** Geräte, auf denen der Auftakt stehen bleibt (`keepOpening`). */
const keepsOpening = new WeakSet<Page>();

/** Der Auftakt eines Kapitels, wenn er gerade über der App liegt. */
export const openingScene = (page: Page): Locator => page.getByTestId('opening');

/** Tippt im Auftakt auf seinen einen Knopf und wartet, bis Bus oder Boot aus dem Bild gefahren ist (gut zwei Sekunden). Danach steht die App auf Home. */
export async function passOpening(page: Page): Promise<void> {
  await openingScene(page).getByRole('button').click();
  await expect(openingScene(page)).toHaveCount(0, { timeout: timeLimit(10_000) });
}

/** Dasselbe ohne Abfahrt, für Tests, denen es nicht um den Auftakt geht. */
async function skipOpening(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await passOpening(page);
  await page.emulateMedia({ reducedMotion: null });
}

/**
 * Stellt die Uhr des Servers für diese Geräte: Jede ihrer Anfragen trägt den Kopf X-Test-Now, den der lokale
 * Worker als Serverzeit nimmt. Andere Tests, die gleichzeitig laufen, merken davon nichts.
 */
export async function setClock(phones: Phone[], now: string): Promise<void> {
  for (const phone of phones) {
    await phone.context.setExtraHTTPHeaders({ 'X-Test-Now': now });
    phone.clock = now;
  }
}

const open: BrowserContext[] = [];

/** Neues Gerät mit leerem Speicher. */
export async function phone(browser: Browser, options: PhoneOptions = {}): Promise<Phone> {
  const context = await browser.newContext(options.build ? { serviceWorkers: 'block' } : {});
  if (options.build) {
    const root = `dist-e2e/${options.build}`;
    if (!existsSync(join(root, 'index.html'))) throw new Error(`${root} fehlt (e2e/build-versions.ts)`);
    await context.route(
      (url) => url.pathname.startsWith('/paartrip/'),
      (route) => route.fulfill({ path: join(root, new URL(route.request().url()).pathname.slice('/paartrip/'.length) || 'index.html') }),
    );
  }
  open.push(context);
  if (options.now) await context.setExtraHTTPHeaders({ 'X-Test-Now': options.now });
  if (options.safeArea) {
    // Desktop-Browser kennen env(safe-area-inset-*) nur als 0; die App liest die Ränder deshalb aus diesen Variablen.
    await context.addInitScript((area) => {
      const apply = () => {
        const style = document.createElement('style');
        style.textContent = `:root{--safe-top:${area.top}px !important;--safe-right:${area.right}px !important;--safe-bottom:${area.bottom}px !important;--safe-left:${area.left}px !important}`;
        document.documentElement.append(style);
      };
      // Das Skript läuft, bevor es ein Dokument gibt: warten, bis das Wurzelelement da ist.
      if (document.documentElement) apply();
      else {
        const watcher = new MutationObserver(() => {
          if (!document.documentElement) return;
          watcher.disconnect();
          apply();
        });
        watcher.observe(document, { childList: true });
      }
    }, options.safeArea);
  }
  const page = await context.newPage();
  if (options.keepOpening) keepsOpening.add(page);
  await page.goto('./');
  return { context, page, ...(options.now ? { clock: options.now } : {}) };
}

/** Nach jedem Test aufrufen (test.afterEach). */
export async function closePhones(): Promise<void> {
  for (const context of open.splice(0)) await context.close();
}

/** Rückkehr in die App: iOS lädt die Seite nicht neu, es meldet nur visibilitychange. Danach wird abgeglichen. */
export async function returnToApp(page: Page): Promise<void> {
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

/** Eine Bewegung, die Svelte über element.animate begonnen hat (Übergänge aus src/lib/motion.ts). */
export interface Motion {
  /** Am Bildschirm selbst (main > .screen, Übergang arrive). */
  screen: boolean;
  /** id des Stücks, wenn die Bewegung an der Gruppe um ein Stück im Haus hängt (Übergang settle). */
  piece: string | null;
  /** Dauer in ms; 0 heißt: keine sichtbare Bewegung. */
  ms: number;
}

/**
 * Hält ab jetzt jede begonnene Bewegung fest – auch nach dem Neuladen. Die Übergänge dauern nur Bruchteile
 * einer Sekunde; unter Last sind sie oft vorbei, bevor ein Test nachsieht. So prüft er, was begonnen hat.
 */
export async function recordMotion(page: Page): Promise<void> {
  const install = () => {
    const w = window as unknown as { motions?: Motion[] };
    if (w.motions) return;
    const motions: Motion[] = [];
    w.motions = motions;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, keyframes, options) {
      motions.push({
        screen: this.matches('main > .screen'),
        piece: this.querySelector(':scope > svg[data-piece]')?.getAttribute('data-piece') ?? null,
        ms: typeof options === 'number' ? options : Number(options?.duration ?? 0),
      });
      return animate.call(this, keyframes, options);
    };
  };
  await page.addInitScript(install);
  await page.evaluate(install);
}

/** Die seit `recordMotion` bzw. seit dem letzten Laden begonnenen sichtbaren Bewegungen (Dauer über 0). */
export const motions = (page: Page): Promise<Motion[]> =>
  page.evaluate(() => ((window as unknown as { motions?: Motion[] }).motions ?? []).filter((motion) => motion.ms > 0));

export async function startHouse(page: Page, name: string): Promise<string> {
  await page.getByLabel('Your first name').fill(name);
  await page.getByRole('button', { name: 'Open the door' }).click();
  const code = await page.getByTestId('pairing-code').innerText();
  expect(code).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  return code;
}

export async function moveIn(page: Page, name: string, code: string): Promise<void> {
  await page.getByRole('button', { name: 'I have a code' }).click();
  await page.getByLabel('Your first name').fill(name);
  await page.getByLabel('Code from your partner').fill(code);
  await page.getByRole('button', { name: 'Move in' }).click();
}

/** Ada (Gerät A) legt an, Bao (Gerät B) zieht ein. */
export async function pair(browser: Browser, options: PhoneOptions = {}): Promise<{ a: Phone; b: Phone; code: string }> {
  const a = await phone(browser, options);
  const code = await startHouse(a.page, 'Ada');
  const b = await phone(browser, options);
  await moveIn(b.page, 'Bao', code);
  await expect(b.page.getByTestId('house-names')).toHaveText('Bao & Ada');
  await returnToApp(a.page);
  await expect(a.page.getByTestId('house-names')).toHaveText('Ada & Bao');
  a.code = b.code = code.replace('-', '');
  return { a, b, code };
}

// ---------------------------------------------------------------- Navigation

export type TabName = 'Home' | 'Today' | 'Gifts';

export async function openTab(page: Page, name: TabName): Promise<void> {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click();
}

export async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
}

export async function closeSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Close settings' }).click();
}

/** Der Stand des Abgleichs – auch dann lesbar, wenn der Streifen nicht zu sehen ist. */
export const syncStatus = (page: Page): Locator => page.getByTestId('sync-status');

/**
 * Liest alles mit, was der Server an dieses Gerät schickt. `texts()` wartet, bis jede bis dahin begonnene
 * Antwort ganz gelesen ist – sonst könnte gerade die letzte in einer Prüfung fehlen.
 */
export function recordResponses(page: Page): { texts(): Promise<string[]> } {
  const api = localApi();
  const reading: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.url().startsWith(api)) reading.push(response.text().catch(() => ''));
  });
  return { texts: () => Promise.all(reading) };
}

// ---------------------------------------------------------------- Geschenke

export async function wrapGift(page: Page, text: string): Promise<void> {
  await openTab(page, 'Gifts');
  await page.getByLabel('Your promise').fill(text);
  await page.getByRole('button', { name: 'Wrap it up' }).click();
}

// Geheime Gutscheine (die festen aus den Inhalten stehen in denselben Listen).
export const giftsFromMe = (page: Page): Locator => page.locator('[data-testid="gift"][data-kind="secret"][data-from="me"]');
export const giftsForMe = (page: Page): Locator => page.locator('[data-testid="gift"][data-kind="secret"][data-from="partner"]');

// ---------------------------------------------------------------- Haus

/** Ruft eine Hilfsroute des Testservers für das Haus dieses Geräts auf (e2e/api-server.ts). */
export async function testRoute(phone: Phone, name: string, query = ''): Promise<void> {
  if (!phone.code) throw new Error('Gerät ist nicht gekoppelt');
  const reply = await phone.page.request.post(`${localApi()}/__test/${name}?code=${phone.code}${query}`);
  expect(reply.status(), `Hilfsroute ${name}`).toBe(204);
}

/**
 * Erledigt die nächste Aufgabe auf dem Server so, wie zwei Spieler es täten (ohne einen Tag zu warten),
 * und wartet, bis dieses Gerät den neuen Stand hat. Für Tests, denen es um das geht, was danach kommt.
 */
export async function finishTask(phone: Phone): Promise<void> {
  await openTab(phone.page, 'Today');
  const progress = phone.page.getByTestId('today-progress');
  const before = Number((await progress.innerText()).split(' ')[0]);
  await testRoute(phone, 'finish-task');
  await returnToApp(phone.page);
  await expect(progress).toHaveText(new RegExp(`^${before + 1} of `));
}

/** Lässt die nächste Aufgabe erscheinen, als wäre ein Tag vergangen. Die Geräte gleichen danach selbst ab (`returnToApp`). */
export const nextTask = (phone: Phone): Promise<void> => testRoute(phone, 'next-task');

/**
 * Wie lange ein einzelner Klick in den Schleifen unten dauern darf, bevor sie von vorn hinsehen (es könnte sich gerade eine
 * Szene über die App gelegt haben). Nicht knapper: Der Test-Browser zeichnet ohne Grafikkarte. Auf einem Rechner mit zwei
 * freien Kernen braucht ein Klick auf Home mehr als eine Sekunde – eine zu kurze Frist bräche dann jeden Versuch ab, und die
 * Schleife käme nie ans Ziel (so geschehen im Workflow am 2026-12-12).
 */
const ONE_TRY = 10_000;

/**
 * Liegt eine Meilenstein-Szene über der App, öffnet das Geschenk und geht weiter, ohne etwas damit zu tun.
 * Tut nichts, wenn keine da ist.
 */
export async function passMilestone(page: Page): Promise<void> {
  const scene = page.getByTestId('milestone');
  if (!(await scene.isVisible())) return;
  const gift = scene.getByRole('button', { name: 'Open the gift' });
  if (await gift.isVisible()) await gift.click({ timeout: ONE_TRY });
  // Begrenzte Frist: Ist die Szene inzwischen weg, soll der Aufrufer neu hinsehen, statt hier zu warten.
  await scene.getByRole('button', { name: /^(Later|Continue)$/ }).click({ timeout: ONE_TRY });
}

/** Wie `openTab`, geht aber vorher an einer Meilenstein-Szene vorbei, falls eine über der App liegt. */
export async function openTabPastMilestone(page: Page, name: TabName): Promise<void> {
  await expect(async () => {
    await passMilestone(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click({ timeout: ONE_TRY });
    await expect(page.getByTestId('milestone')).toHaveCount(0, { timeout: 500 });
  }).toPass();
}

/** Spielt auf dem Server so weit, bis diese Aufgabe die laufende ist, und zeigt sie auf beiden Geräten. */
export async function openTask(phones: Phone[], taskId: string): Promise<void> {
  await testRoute(phones[0]!, 'open-task', `&task=${taskId}`);
  for (const { page } of phones) {
    let tries = 0;
    // Der Abgleich läuft noch; unterwegs erreichte Meilensteine zeigen erst ihre Szene.
    await expect(async () => {
      // Kam der Stand nicht an (eine Anfrage kann verloren gehen), kehrt der Spieler noch einmal in die App zurück – von selbst
      // versucht sie es nicht ständig neu.
      if (tries++ % 5 === 0) await returnToApp(page);
      await passMilestone(page);
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Today' }).click({ timeout: ONE_TRY });
      await expect(page.locator(`[data-testid="task"][data-task="${taskId}"]`)).toBeVisible({ timeout: 1000 });
      // Mit dem Stand, der die Aufgabe bringt, kann auch erst die Szene gekommen sein – dann noch eine Runde.
      await expect(page.getByTestId('milestone')).toHaveCount(0, { timeout: 500 });
    }).toPass();
  }
}

/** Die Karte der laufenden, offenen Aufgabe (Today). */
export const taskCard = (page: Page): Locator => page.getByTestId('task');

/** Die Karte mit dem nächsten Schritt im Haus (Home). */
export const moveCard = (page: Page): Locator => page.getByTestId('move');

/** Ein Stück, das im Haus steht. */
export const pieceInHouse = (page: Page, pieceId: string): Locator => page.locator(`svg[data-piece="${pieceId}"]`);

/**
 * Spielt auf dem Server das laufende Kapitel zu Ende: jede Aufgabe, jeder Bauzug, jedes Dekostück, jede Szene
 * für beide (Hilfsroute finish-chapter). Die Geräte holen den Stand danach selbst (`returnToApp`, "Refresh").
 * Die Aufgaben gelten als an dem Tag erledigt, auf den die Uhr des Geräts gestellt ist (`setClock`), sonst heute.
 */
export const finishChapter = (phone: Phone): Promise<void> =>
  testRoute(phone, 'finish-chapter', phone.clock ? `&now=${encodeURIComponent(phone.clock)}` : '');

/**
 * Spielt auf dem Server die ersten `count` Kapitel eines frischen Hauses je zu Ende, eines pro Tag: Das erste noch am
 * Tag der Kopplung, jedes weitere beginnt am Tag nach dem vorigen (Uhr: heute + i). Danach ist das letzte erledigt; das
 * nächste beginnt frühestens, wenn die Uhr einen Tag weiter steht (`daysLater(…, count)`) und ein Gerät abgleicht.
 * `afterEach` läuft nach jedem erledigten Kapitel, wenn `a` den Stand geholt hat.
 */
export async function finishChapters(a: Phone, b: Phone, count: number, afterEach?: (index: number) => Promise<void>): Promise<void> {
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      await daysLater([a, b], i);
      await refresh(a.page);
    }
    await finishChapter(a);
    if (afterEach) {
      await returnToApp(a.page);
      await afterEach(i);
    }
  }
}

/**
 * Dasselbe Ergebnis wie `finishChapters`, aber in einem Schritt auf dem Server, ohne dass die Geräte dazwischen abgleichen:
 * für Tests, denen es nur um das Kapitel danach geht. Wie ein Gerät den Wechsel erlebt, prüft chapters.spec.ts.
 */
const skipChapters = (phone: Phone, count: number): Promise<void> => testRoute(phone, 'finish-chapter', `&count=${count}`);

/**
 * Zwei gekoppelte Geräte (mit Safe Area), alle echten Kapitel auf dem Server zu Ende gespielt, der Tag danach: Beide
 * stehen am Anfang des ersten Testkapitels (Präfix t2-, `testChapters().house`), auf Today. Nur im Projekt mit
 * Testkapitel (playwright.config.ts) sinnvoll.
 */
export async function houseChapter(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  await skipChapters(a, realChapterCount());
  await daysLater([a, b], realChapterCount());
  for (const { page } of [a, b]) {
    await refresh(page);
    await openTab(page, 'Today');
  }
  return { a, b };
}

/** Stellt die Uhr des Servers `days` Tage nach heute auf Mittag (UTC – in Berlin derselbe Kalendertag). */
export async function daysLater(phones: Phone[], days: number): Promise<void> {
  let day = dayKey(new Date().toISOString());
  for (let i = 0; i < days; i++) day = nextDay(day);
  await setClock(phones, `${day}T12:00:00Z`);
}

/** Der Tag der gestellten Serverzeit (in Tagen nach heute), an dem `tripChapter` aufhört: Alles davor ist gespielt. */
export const tripStartDay = (): number => realChapterCount() + 1;

/**
 * Zwei gekoppelte Geräte am Anfang der Test-Reise (Präfix t3-, `testChapters().trip`): Alle echten Kapitel und das
 * Test-Haus davor werden über die Hilfsroute abgeschlossen, je mit einem Tag Abstand. Beide stehen danach auf Home.
 */
export async function tripChapter(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  await skipChapters(a, realChapterCount() + 1);
  await daysLater([a, b], tripStartDay());
  for (const { page } of [a, b]) {
    await refresh(page);
    await openTabPastMilestone(page, 'Home');
  }
  return { a, b };
}

/** Zwei gekoppelte Geräte am Morgen der Test-Seereise (Präfix t5-, `testChapters().voyage`): Mit dem nächsten Abgleich kommt ihr Auftakt. */
export async function voyageMorning(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  await skipChapters(a, realChapterCount() + 3);
  await daysLater([a, b], realChapterCount() + 3);
  return { a, b };
}

/** Dasselbe, an ihrem Auftakt und den Filmen vorbei. Beide stehen danach auf Home. */
export async function voyageChapter(browser: Browser): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await voyageMorning(browser);
  for (const { page } of [a, b]) await catchUp(page);
  return { a, b };
}

/** Holt den neuen Stand und geht an allem vorbei, was dabei oder schon vorher über der App liegt: Auftakt, Filme, Szenen mit Geschenk. */
export async function catchUp(page: Page): Promise<void> {
  const film = page.getByTestId('film');
  const scene = page.getByTestId('milestone');
  const pass = () =>
    expect(async () => {
      if (await film.isVisible()) await film.getByRole('button', { name: 'Later', exact: true }).click({ timeout: ONE_TRY });
      await passMilestone(page);
      await expect(film.or(scene)).toHaveCount(0, { timeout: 500 });
    }).toPass();
  await pass();
  await refresh(page);
  await pass();
}

/**
 * Wie ein Tippen auf "Refresh" in der Kopfleiste und Warten, bis der Abgleich durch ist. Bringt er Kapitel 2, liegt danach
 * dessen Auftakt über der App: Das Gerät geht gleich daran vorbei (außer mit `keepOpening`). Das geschieht bewusst hier und
 * nicht von selbst bei der nächsten Prüfung (`addLocatorHandler`) – dort ginge die Zeit von deren Frist ab.
 */
export async function refresh(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-busy', 'true');
  if (!keepsOpening.has(page) && (await openingScene(page).isVisible())) await skipOpening(page);
}
