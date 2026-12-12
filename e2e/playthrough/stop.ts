// Was an jedem Halt stimmen muss: bei der Ankunft Karte, Name, Landschaft und Postkarte, am Ende die Tagebuchseite mit
// den Fotos, Notizen, Fragen und der Szene dieses Halts. Alles wird aus den Inhalten und aus dem abgeleitet, was der
// Durchlauf gespielt hat.
import { expect, type Page } from '@playwright/test';
import type { Slot } from '../../shared/model.ts';
import { nameInText } from '../../src/lib/trip.ts';
import { openTab } from '../phones.ts';
import { checkScreen } from '../screen-checks.ts';
import { legs, type Leg, taskAt, trip } from './content.ts';
import { pad } from './pick.ts';
import { answerLabel, NAMES } from './questions.ts';
import { OTHER, phoneOf, type Run, SLOTS } from './run.ts';

const map = (page: Page) => page.getByTestId('trip-map');
const journal = (page: Page) => page.getByTestId('journal');
const stopPrefix = (leg: Leg) => `play-stop${pad(leg.index + 1)}`;

/** Wie die Karte nach der Ankunft am Halt `leg` aussieht: Zustand und Text jedes Halts. */
function expectedStops(leg: Leg): { id: string; state: string; text: string }[] {
  return legs.map((other) => {
    const state = other.index < leg.index ? 'visited' : other.index === leg.index ? 'here' : other.index === leg.index + 1 ? 'next' : 'ahead';
    return { id: other.stop.id, state, text: state === 'next' ? `Next: ${other.stop.name}` : state === 'ahead' ? '' : other.stop.name };
  });
}

/** Das Schiff liegt auf einem Meeresband bei `from`, bis ein Halt auf einer Karte darunter erreicht ist. */
function expectedFerries(leg: Leg): { map: string; side: string }[] {
  const mapIndex = (id: string) => trip.route.maps.findIndex((m) => m.id === id);
  return trip.route.maps.filter((m) => m.ferry).map((m) => ({ map: m.id, side: mapIndex(leg.stop.map) > mapIndex(m.id) ? 'to' : 'from' }));
}

/** Home bei der Ankunft an diesem Halt: Fortschritt, Karte, Bus, Hinweis auf die Postkarte – und Bilder. */
async function checkHome(run: Run, slot: Slot, leg: Leg): Promise<void> {
  const page = phoneOf(run, slot).page;
  await openTab(page, 'Home');
  await expect(page.getByTestId('house-names')).toHaveText(`${NAMES[slot]} & ${NAMES[OTHER[slot]]}`);
  await expect(page.getByText(`Chapter ${trip.number}`, { exact: true })).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText(`Stop ${leg.index + 1} of ${legs.length} · ${leg.stop.name} · next gift after task ${leg.last}`);

  // Karte: jeder Halt im richtigen Zustand mit dem richtigen Namen; kommende Halte bleiben eine Überraschung.
  const stops = () =>
    page.getByTestId('stop').evaluateAll((list) => list.map((element) => ({ id: element.getAttribute('data-stop') ?? '', state: element.getAttribute('data-state') ?? '', text: (element.querySelector('.tag')?.textContent ?? '').trim() })));
  await expect.poll(stops).toEqual(expectedStops(leg));
  const text = await page.locator('main').innerText();
  for (const later of legs.filter((other) => other.index > leg.index + 1)) expect(text, `${later.stop.name} steht vor der Ankunft im Text`).not.toContain(later.stop.name);
  const ferries = () => page.getByTestId('ferry').evaluateAll((list) => list.map((element) => ({ map: element.closest('[data-map]')?.getAttribute('data-map') ?? '', side: element.getAttribute('data-side') ?? '' })));
  await expect.poll(ferries).toEqual(expectedFerries(leg));

  // Bus: die Landschaft dieses Halts; der Hinweis auf die Postkarte.
  await expect(page.getByTestId('bus')).toHaveAttribute('data-stop', leg.stop.id);
  await expect(page.locator('[data-testid="bus"] .scenery svg')).toHaveCount(1);
  // Nicht nur das Kennzeichen, die Zeichnung selbst: Jede id einer Landschaft beginnt mit der id ihres Halts (checkContent).
  expect(await page.locator(`[data-testid="bus"] .scenery svg [id^="${leg.stop.id}-"]`).count(), `Landschaft von ${leg.stop.name}`).toBeGreaterThan(0);
  await expect(page.getByTestId('postcard-hint')).toHaveText(`A postcard from ${nameInText(leg.stop)}`);
  await expect(page.getByTestId('journal-button')).toBeEnabled();

  const name = `${stopPrefix(leg)}-%-${slot}`;
  await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
  await checkScreen(page, name.replace('%', 'home'));
  await map(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, name.replace('%', 'map'));
  await page.getByTestId('bus').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await checkScreen(page, name.replace('%', 'bus'));
  await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
}

/** Öffnet die Postkarte über den Hinweis auf Home: Die Seite des Halts mit seiner Postkarte, noch leer. */
async function openPostcard(run: Run, slot: Slot, leg: Leg): Promise<void> {
  const page = phoneOf(run, slot).page;
  await page.getByTestId('postcard-hint').click();
  await expect(journal(page)).toHaveAttribute('data-stop', leg.stop.id);
  await expect(page.getByRole('heading', { level: 2, name: leg.stop.name })).toBeVisible();
  await expect(page.getByText(`Stop ${leg.index + 1} of ${legs.length}`)).toBeVisible();
  await expect(page.getByText(`Greetings from ${nameInText(leg.stop)}`)).toBeVisible();
  await expect(page.getByTestId('postcard')).toContainText(leg.stop.postcard.text);
  // Gerade angekommen: Die Seite wartet noch auf ihre Einträge.
  await expect(page.getByTestId('journal-item')).toHaveCount(0);
  await expect(page.getByTestId('journal-empty')).toBeVisible();
  await expect(page.getByTestId('journal-pending')).toBeVisible();
  await expect(page.getByTestId('journal-scene')).toHaveCount(0);
  await checkScreen(page, `${stopPrefix(leg)}-postcard-${slot}`);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(journal(page)).toHaveCount(0);
  // Gesehen ist gesehen: Auf diesem Gerät kündigt Home die Postkarte nicht mehr an.
  await expect(page.getByTestId('postcard-hint')).toHaveCount(0);
}

/** Alles bei der Ankunft an einem Halt, auf beiden Geräten (Today zeigt schon die erste Aufgabe des Halts). */
export async function arrive(run: Run, leg: Leg): Promise<void> {
  for (const slot of SLOTS) await checkHome(run, slot, leg);
  for (const slot of SLOTS) {
    // Jedes Gerät hat seine eigene Postkarte: Die des anderen bleibt angekündigt, bis es sie selbst öffnet.
    await openPostcard(run, slot, leg);
    await expect(phoneOf(run, OTHER[slot]).page.getByTestId('postcard-hint')).toHaveCount(slot === 'a' ? 1 : 0);
  }
}

// ---------------------------------------------------------------- Tagebuchseite am Ende des Halts

/** Die Tagebuchseite am Ende eines Halts: Fotos, Notizen, Fragen und die Szene – und nichts sonst. */
export async function checkJournal(run: Run, leg: Leg): Promise<void> {
  for (const slot of SLOTS) {
    const page = phoneOf(run, slot).page;
    await openTab(page, 'Home');
    await page.getByTestId('journal-button').click();
    await expect(journal(page)).toHaveAttribute('data-stop', leg.stop.id);
    await expect(page.getByTestId('postcard')).toContainText(leg.stop.postcard.text);

    // Eintrag für Eintrag in der Reihenfolge der Aufgaben; Rätsel und Aufgaben im echten Leben stehen nicht darin.
    const items = page.getByTestId('journal-item');
    const wanted: { kind: string; id: string }[] = [];
    for (let n = leg.first; n <= leg.last; n++) {
      const task = taskAt(n);
      if (task.type === 'knowme') wanted.push({ kind: 'question', id: task.id });
      else if (task.type === 'share') wanted.push({ kind: task.kind, id: task.id });
    }
    await expect(items).toHaveCount(wanted.length);
    if (wanted.length === 0) await expect(page.getByTestId('journal-empty')).toBeVisible();
    for (const [index, entry] of wanted.entries()) {
      const item = items.nth(index);
      await expect(item, `Eintrag ${index + 1} (${entry.id})`).toHaveAttribute('data-kind', entry.kind);
      const task = trip.tasks.find((t) => t.id === entry.id)!;
      if (task.type === 'knowme') {
        const plan = run.questions.get(task.id)!;
        await expect(item.locator('h3')).toHaveText(task.question);
        await expect(item.locator('dd[data-slot="a"]')).toHaveText(answerLabel(task, plan.entries.a.own));
        await expect(item.locator('dd[data-slot="b"]')).toHaveText(answerLabel(task, plan.entries.b.own));
        const hearts = SLOTS.filter((s) => plan.hearts[s]);
        await expect(item.getByTestId('journal-hearts')).toHaveCount(hearts.length > 0 ? 1 : 0);
        if (hearts.length > 0) await expect(item.getByTestId('journal-hearts')).toContainText(hearts.length === 2 ? 'Both guessed it' : `${NAMES[hearts[0]!]} guessed it`);
      } else if (task.type === 'share') {
        const given = run.shared.get(task.id) ?? {};
        const contributions = SLOTS.flatMap((s) => (given[s] ? [{ slot: s, ...given[s]! }] : []));
        await expect(item.locator('.eyebrow').first()).toHaveText(task.title);
        if (task.kind === 'photo') {
          await expect(item.locator('[data-testid="photo"] img')).toHaveCount(contributions.length);
          for (const c of contributions) {
            await expect(item).toContainText(NAMES[c.slot]);
            if (c.text) await expect(item).toContainText(c.text);
          }
        } else {
          await expect(item.locator('blockquote')).toHaveCount(contributions.length);
          for (const c of contributions) {
            if (c.text) await expect(item).toContainText(c.text);
            await expect(item).toContainText(`— ${NAMES[c.slot]}`);
          }
        }
      }
    }

    // Am Ende des Halts steht die Szene; die Seite ist fertig.
    const story = trip.story.find((s) => s.milestone === leg.last)!;
    await expect(page.getByTestId('journal-scene')).toContainText(story.title);
    await expect(page.getByTestId('journal-scene')).toContainText(story.text);
    await expect(page.getByTestId('journal-pending')).toHaveCount(0);
    await expect(page.getByTestId('journal-empty')).toHaveCount(wanted.length === 0 ? 1 : 0);
    await expect(page.getByText(`Stop ${leg.index + 1} of ${legs.length}`)).toBeVisible();

    await page.locator('main').evaluate((main) => main.scrollTo(0, 0));
    await checkScreen(page, `${stopPrefix(leg)}-journal-${slot}`);
    await page.locator('main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
    await checkScreen(page, `${stopPrefix(leg)}-journal-end-${slot}`);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(journal(page)).toHaveCount(0);
  }
}
