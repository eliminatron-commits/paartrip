// Der ganze Durchlauf von Kapitel 2 (die Reise) mit den echten Inhalten, so wie das Paar ihn erlebt: zwei iPhones (WebKit,
// 440×956 mit Safe Area), alles über die Oberfläche, gegen den lokalen Worker mit gestellter Uhr – jeden Tag eine Aufgabe.
// Nur die Kapitel davor werden über die Hilfsroute abgeschlossen. Eigener Lauf: `npm run test:playthrough`
// (playwright.playthrough.config.ts); er gehört nicht zu `npm run test:e2e`, damit der Workflow nicht länger wird.
// Je Aufgabe ein `test.step` – scheitert etwas, nennt der Fehler den Tag. Die Helfer liegen in e2e/playthrough/:
//   content.ts (aus den Inhalten abgeleitet), questions.ts, tasks.ts (je Aufgabenart), house.ts (Bauzug, Szene, Geschenke),
//   stop.ts (Ankunft und Tagebuch je Halt), watch.ts (Konsole, Verborgenes, ruhiger Abgleich).
// Bilder: screenshots/play-… (je Halt und je Aufgabe); jedes geht durch die Prüfung der Ränder und Tap-Ziele.
// Mit PLAYTHROUGH_SECRETS=1 hinterlegen beide unterwegs einen geheimen Gutschein. Er nimmt dem Dekostück seines Meilensteins
// den Platz, deshalb ist das ein zweiter Lauf: Im ersten kommen alle Dekostücke in den Bus, er wird ganz voll.
import { mkdir } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Slot } from '../shared/model.ts';
import { closePhones, daysLater, finishChapters, openingScene, openTab, openTabPastMilestone, pair, passOpening, refresh, SAFE_AREA, taskCard } from './phones.ts';
import { checkScreen } from './screen-checks.ts';
import { decorations, earlier, legOf, legs, taskAt, taskCount, trip, turnCount } from './playthrough/content.ts';
import { checkGifts, checkVeiled, depositSecret, handleScene, hiddenFor, playTurn, turnAfter } from './playthrough/house.ts';
import { pad } from './playthrough/pick.ts';
import { catchUp, phoneOf, type Run, scene, SLOTS, standingPieces } from './playthrough/run.ts';
import { arrive, checkJournal } from './playthrough/stop.ts';
import { playQuestion, playRealLife, playShare } from './playthrough/tasks.ts';
import { expectSyncQuiet, watchErrors, watchLeaks } from './playthrough/watch.ts';

test.afterEach(closePhones);

/** An diesen Halten hinterlegt einer vorher einen geheimen Gutschein, abwechselnd Ada und Bao (nur im zweiten Lauf, siehe oben). */
const DEPOSIT_LEGS = process.env.PLAYTHROUGH_SECRETS !== '1' ? [] : [...new Set([Math.floor(legs.length / 5), Math.floor((legs.length * 3) / 5)])];

/** Kein Hinweis auf ein weiteres Kapitel, auf keinem Reiter. */
const NEXT_CHAPTER = /next chapter|chapter 3/i;

test('Kapitel 2 von der ersten bis zur letzten Aufgabe, Tag für Tag auf zwei iPhones', async ({ browser }) => {
  await mkdir('screenshots', { recursive: true });
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA, keepOpening: true });
  const run: Run = { a, b, n: 0, closing: false, questions: new Map(), shared: new Map(), deposits: [], standing: 0, placed: new Map() };
  const errors = { a: watchErrors(a.page), b: watchErrors(b.page) };
  const leaks = { a: watchLeaks(a.page, () => hiddenFor(run, 'a')), b: watchLeaks(b.page, () => hiddenFor(run, 'b')) };

  /** Konsole, Serverantworten und Abgleich: Nichts davon darf etwas melden. */
  async function expectQuiet(where: string): Promise<void> {
    for (const slot of SLOTS) {
      const page = phoneOf(run, slot).page;
      await expectSyncQuiet(page, `${where} (${slot})`);
      expect(errors[slot].take(), `${where}: Fehler auf Gerät ${slot}`).toEqual([]);
      const expectsReads = hiddenFor(run, slot).length > 0;
      const { leaks: found, read } = await leaks[slot].check();
      expect(found, `${where}: Verborgenes in einer Antwort an Gerät ${slot}`).toEqual([]);
      // Solange noch etwas verborgen ist, wurde auch wirklich gelesen.
      if (expectsReads) expect(read, `${where}: durchsuchte Antworten an Gerät ${slot}`).toBeGreaterThan(0);
    }
  }

  // ---------------------------------------------------------------- Kapitel davor
  let earlierStanding = 0;
  await test.step('die Kapitel davor über die Hilfsroute abschließen', async () => {
    // Die Uhr steht von Anfang an auf Mittag UTC (derselbe Kalendertag in Berlin), damit jeder Tag danach ein neuer ist.
    await daysLater([a, b], 0);
    await finishChapters(a, b, earlier.length);
    for (const { page } of [a, b]) {
      await refresh(page);
      await openTabPastMilestone(page, 'Home');
    }
    earlierStanding = await standingPieces(a.page).count();
    expect(earlierStanding, 'das Haus des ersten Kapitels ist eingerichtet').toBeGreaterThan(0);
    await expectQuiet('nach den Kapiteln davor');
  });
  /** Der Tag der gestellten Uhr, an dem das letzte der Kapitel davor endet. */
  const day0 = earlier.length - 1;

  /** Geht an einer Meilenstein-Szene vorbei (und merkt sich, bei wem sie lag); danach steht das Gerät wieder auf Today. */
  let handled = new Set<Slot>();
  const clear = async (slot: Slot, expected = false): Promise<void> => {
    const page = phoneOf(run, slot).page;
    // Mit dem letzten Schritt der Aufgabe kommt die Szene: kurz abwarten, sonst liegt sie dem nächsten Klick im Weg.
    if (expected && trip.milestones.includes(run.n) && !handled.has(slot)) await expect(scene(page)).toBeVisible({ timeout: 5000 });
    if (!(await handleScene(run, slot))) return;
    handled.add(slot);
    await openTab(page, 'Today');
  };

  // ---------------------------------------------------------------- Aufgabe für Aufgabe
  for (let n = 1; n <= taskCount; n++) {
    const task = taskAt(n);
    await test.step(`Aufgabe ${n} von ${taskCount}: ${task.id} (${task.type})`, async () => {
      run.n = n;
      run.closing = false;
      handled = new Set();
      const leg = legOf(n);

      // Ein neuer Tag: Beide kommen in die App zurück, Today zeigt die Aufgabe.
      await daysLater([a, b], day0 + n);
      for (const { page } of [a, b]) {
        await refresh(page);
        // Das Kapitel beginnt mit seinem Auftakt, bei jedem einmal; danach liegt er nie mehr über der App.
        if (n === 1 && trip.opening) {
          await expect(openingScene(page)).toContainText(trip.opening.text);
          await passOpening(page);
        }
        await openTab(page, 'Today');
        await expect(taskCard(page)).toHaveAttribute('data-task', task.id);
        await expect(openingScene(page)).toHaveCount(0);
      }

      // Am Tag eines festen Gutscheins liegt er noch verhüllt da; danach zurück zur Aufgabe.
      if (trip.milestones.includes(n)) {
        await checkVeiled(run);
        for (const { page } of [a, b]) await openTab(page, 'Today');
      }

      // Die erste Aufgabe eines Halts: Das Paar ist angekommen.
      if (n === leg.first) {
        await arrive(run, leg);
        const at = DEPOSIT_LEGS.indexOf(leg.index);
        if (at >= 0) await depositSecret(run, at % 2 === 0 ? 'a' : 'b', n);
        for (const { page } of [a, b]) {
          await openTab(page, 'Today');
          await expect(taskCard(page)).toHaveAttribute('data-task', task.id);
        }
      }

      // Today vor dem Antworten, bei beiden.
      for (const slot of SLOTS) await checkScreen(phoneOf(run, slot).page, `play-${pad(n)}-${task.id}-${slot}`);

      switch (task.type) {
        case 'knowme':
          await playQuestion(run, task, clear);
          break;
        case 'share':
          await playShare(run, task, clear);
          break;
        case 'reallife':
          await playRealLife(run, task, clear);
          break;
        case 'puzzle':
          throw new Error(`Aufgabe ${task.id}: Rätsel sind im Durchlauf nicht vorgesehen`);
      }

      // Meilenstein: Die Szene liegt bei beiden über der App – sie war vielleicht schon mitten in der Aufgabe im Weg.
      if (trip.milestones.includes(n)) {
        for (const slot of SLOTS.filter((s) => !handled.has(s))) {
          const page = phoneOf(run, slot).page;
          await catchUp(page, () => expect(scene(page)).toBeVisible({ timeout: 1500 }));
          await clear(slot);
        }
        expect([...handled].sort(), `Szene bei Aufgabe ${n}`).toEqual(SLOTS);
        await checkGifts(run);
      } else {
        for (const { page } of [a, b]) await expect(scene(page)).toHaveCount(0);
      }

      // Erledigt, bei beiden: Today sagt es, der Stand stimmt.
      for (const slot of SLOTS) {
        const page = phoneOf(run, slot).page;
        await openTab(page, 'Today');
        await catchUp(page, () => expect(page.getByTestId('task-done')).toBeVisible({ timeout: 1500 }));
        await expect(page.getByTestId('today-progress')).toHaveText(`${n} of ${taskCount} tasks done.`);
        await expect(page.getByTestId('task-done')).toContainText(n < taskCount ? 'A new task arrives tomorrow.' : 'That was the last one');
        await checkScreen(page, `play-${pad(n)}-${task.id}-done-${slot}`);
      }

      // Jede dritte Aufgabe bringt einen Bauzug.
      const turn = turnAfter(n);
      if (turn !== null) await playTurn(run, turn);

      // Das Ende eines Halts: Die Tagebuchseite zeigt, was dort erlebt wurde.
      if (n === leg.last) await checkJournal(run, leg);

      await expectQuiet(`nach Aufgabe ${n}`);
    });
  }

  // ---------------------------------------------------------------- Ende
  await test.step('Ende: 60 Aufgaben, der Bus ist eingerichtet, kein Hinweis auf ein weiteres Kapitel', async () => {
    // Ohne geheime Gutscheine stehen alle Dekostücke, und jeder Platz ist besetzt. Ein hinterlegter Gutschein nimmt dem
    // Dekostück seines Meilensteins den Platz (dort liegt dann der Gutschein).
    const decoStanding = decorations.filter((piece) => !run.deposits.some((d) => d.milestone === piece.milestone));
    const expected = turnCount + decoStanding.length;
    expect(run.standing, 'Stücke, die der Durchlauf gesetzt hat').toBe(expected);
    expect(run.deposits.length, 'hinterlegte Gutscheine').toBe(DEPOSIT_LEGS.length);
    if (DEPOSIT_LEGS.length === 0) expect(expected, 'jeder Platz im Bus ist besetzt').toBe(trip.rooms.flatMap((room) => room.spots).length);

    const quiet = async (when: string): Promise<void> => {
      for (const slot of SLOTS) {
        const page = phoneOf(run, slot).page;
        await refresh(page);
        await openTab(page, 'Today');
        await expect(page.getByTestId('today-progress'), when).toHaveText(`${taskCount} of ${taskCount} tasks done.`);
        await expect(page.getByTestId('task-done'), when).toContainText('That was the last one');
        await expect(page.getByTestId('task-done'), when).toContainText('You finished every task of this chapter together.');
        await expect(page.getByTestId('task-done'), when).not.toContainText('A new task arrives tomorrow');
        await expect(page.getByText(NEXT_CHAPTER), `${when}: Today`).toHaveCount(0);
        await openTab(page, 'Home');
        await expect(page.getByText(`Chapter ${trip.number}`, { exact: true })).toBeVisible();
        await expect(page.getByText(NEXT_CHAPTER), `${when}: Home`).toHaveCount(0);
        await openTab(page, 'Gifts');
        await expect(page.getByTestId('deposit-closed'), when).toHaveText('Every gift of this chapter has been unwrapped.');
        await expect(page.getByText(NEXT_CHAPTER), `${when}: Gifts`).toHaveCount(0);
      }
    };

    for (const slot of SLOTS) {
      const page = phoneOf(run, slot).page;
      // Der Bus: so viele Stücke wie Bauzüge und Dekostücke zusammen; jedes Dekostück steht, außer wo ein Gutschein lag.
      await openTab(page, 'Home');
      await expect(standingPieces(page)).toHaveCount(expected);
      for (const piece of decorations) {
        const stands = decoStanding.includes(piece);
        await expect(page.locator(`svg[data-piece="${piece.id}"]`), `Dekostück ${piece.id}`).toHaveCount(stands ? 1 : 0);
        if (stands) await expect(page.locator(`svg[data-piece="${piece.id}"]`)).toHaveAttribute('data-spot', run.placed.get(piece.id)!);
      }
      await expect(page.getByTestId('move')).toHaveCount(0);

      // Jeder Gutschein des Kapitels ist freigeschaltet und lesbar; die beiden eingelösten sind eingelöst.
      await openTab(page, 'Gifts');
      const texts = [...trip.coupons.map((c) => c.text), ...run.deposits.map((d) => d.text)];
      for (const text of texts) {
        const card = page.locator('[data-testid="gift"]', { hasText: text });
        await expect(card, text.slice(0, 30)).toHaveCount(1);
        await expect(card).not.toHaveAttribute('data-state', 'veiled');
      }
      await expect(page.locator('[data-testid="gift"][data-state="redeemed"]')).toHaveCount(2);
    }
    await quiet('am Ende');
    await expectQuiet('am Ende');

    // Auch am Tag danach und am übernächsten bleibt es still: kein weiteres Kapitel, nichts Neues.
    await daysLater([a, b], day0 + taskCount + 1);
    await quiet('am Tag danach');
    await daysLater([a, b], day0 + taskCount + 2);
    await quiet('am übernächsten Tag');
    await expectQuiet('am Ende, zwei Tage später');
  });

  // ---------------------------------------------------------------- Das alte Haus
  /** Das Haus aus Kapitel 1 lässt sich weiter ansehen: Home führt hin, es sieht aus wie am Ende, und zurück geht es auch. */
  async function visitEarlierHouse(page: Page): Promise<void> {
    await openTab(page, 'Home');
    const visit = page.getByTestId('past-chapter');
    await expect(visit).toHaveCount(earlier.length);
    await visit.first().click();
    await expect(page.getByTestId('past-progress')).toContainText(`${earlier[0]!.tasks.length} tasks together`);
    await expect(standingPieces(page)).toHaveCount(earlierStanding);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByTestId('past-progress')).toHaveCount(0);
  }

  await test.step('das Haus aus Kapitel 1 bleibt ansehbar', async () => {
    for (const { page } of [a, b]) await visitEarlierHouse(page);
  });

  // ---------------------------------------------------------------- Ohne Netz
  await test.step('nach einem Neuladen ohne Netz ist alles noch da', async () => {
    // Was bis hierher gemeldet wurde, ist geprüft; ohne Netz melden die Geräte zu Recht, dass sie nicht abgleichen.
    for (const slot of SLOTS) expect(errors[slot].take(), `Fehler auf Gerät ${slot}`).toEqual([]);
    for (const slot of SLOTS) errors[slot].stop();

    const decoStanding = decorations.filter((piece) => !run.deposits.some((d) => d.milestone === piece.milestone));
    for (const slot of SLOTS) {
      const { page, context } = phoneOf(run, slot);
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      await context.setOffline(true);
      await page.reload();

      await openTab(page, 'Today');
      await expect(page.getByTestId('today-progress')).toHaveText(`${taskCount} of ${taskCount} tasks done.`);
      await expect(page.getByTestId('task-done')).toContainText('That was the last one');
      await openTab(page, 'Home');
      await expect(page.getByTestId('house-names')).toBeVisible();
      await expect(standingPieces(page)).toHaveCount(run.standing);
      for (const piece of decoStanding) await expect(page.locator(`svg[data-piece="${piece.id}"]`)).toHaveAttribute('data-spot', run.placed.get(piece.id)!);
      await expect(page.getByTestId('trip-map')).toBeVisible();

      // Das Tagebuch jedes Halts samt seiner Fotos kommt aus dem Speicher des Geräts.
      for (const leg of legs) {
        await page.getByRole('button', { name: `Open the journal: ${leg.stop.name}` }).click();
        await expect(page.getByTestId('journal')).toHaveAttribute('data-stop', leg.stop.id);
        await expect(page.getByTestId('postcard')).toContainText(leg.stop.postcard.text);
        const photos = page.locator('[data-testid="journal-item"][data-kind="photo"] [data-testid="photo"] img');
        const wanted = [...Array(leg.last - leg.first + 1).keys()].reduce((sum, i) => {
          const t = taskAt(leg.first + i);
          return sum + (t.type === 'share' && t.kind === 'photo' ? Object.values(run.shared.get(t.id) ?? {}).filter((c) => c.shape).length : 0);
        }, 0);
        await expect(photos).toHaveCount(wanted);
        for (const width of await photos.evaluateAll((list) => Promise.all((list as HTMLImageElement[]).map(async (img) => (await img.decode(), img.naturalWidth))))) expect(width).toBeGreaterThan(0);
        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(page.getByTestId('journal')).toHaveCount(0);
      }

      await visitEarlierHouse(page);
      await openTab(page, 'Gifts');
      await expect(page.locator('[data-testid="gift"][data-state="redeemed"]')).toHaveCount(2);
      await context.setOffline(false);
    }
  });
});
