// Das Ende von Kapitel 1 mit den echten Inhalten (Produktions-Build, es gibt kein Kapitel 2): Auch am Tag nach
// der letzten Aufgabe bleibt alles still – dieselbe Meldung wie zuvor, nichts zu besuchen, kein Hinweis auf ein
// nächstes Kapitel. Der Wechsel selbst ist in e2e/chapters.spec.ts mit dem Testkapitel belegt.
import { expect, test } from '@playwright/test';
import { nextDay, dayKey } from '../shared/time.ts';
import { closePhones, finishChapter, openTab, pair, returnToApp, setClock } from './phones.ts';

test.afterEach(closePhones);

test('am Tag nach dem letzten Kapitel bleibt es still: keine Kapitel-Anzeige, kein Hinweis auf ein nächstes', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await finishChapter(a);

  const hints = /next chapter|chapter 2/i;
  const quiet = async (when: string) => {
    for (const { page } of [a, b]) {
      await returnToApp(page);
      await openTab(page, 'Today');
      const done = page.getByTestId('task-done');
      await expect(done, when).toContainText('That was the last one');
      await expect(done, when).toContainText('You finished every task of this chapter together.');
      await expect(page.getByText(hints), `${when}: Today`).toHaveCount(0);
      await openTab(page, 'Home');
      await expect(page.getByTestId('house-names')).toBeVisible();
      await expect(page.getByTestId('past-chapter'), `${when}: Home`).toHaveCount(0);
      await expect(page.getByText(hints), `${when}: Home`).toHaveCount(0);
      await expect(page.locator('.eyebrow', { hasText: /^Chapter / })).toHaveText('Chapter 1');
      // Ein Haus, keine Reise: keine Karte, kein Tagebuch, keine Postkarte, kein Bus zum Wischen.
      for (const trip of ['trip-map', 'journal-button', 'postcard-hint', 'bus', 'bus-pan']) {
        await expect(page.getByTestId(trip), `${when}: ${trip} auf Home`).toHaveCount(0);
      }
      await openTab(page, 'Gifts');
      await expect(page.getByRole('heading', { name: 'Gifts', level: 2 })).toBeVisible();
      await expect(page.getByTestId('deposit-closed'), when).toHaveText('Every gift of this chapter has been unwrapped.');
      await expect(page.getByText(hints), `${when}: Gifts`).toHaveCount(0);
    }
  };

  await quiet('am selben Tag');
  // Der Tag danach (Mittag UTC liegt in Berlin am selben Kalendertag): Der Abgleich ändert nichts.
  await setClock([a, b], `${nextDay(dayKey(new Date().toISOString()))}T12:00:00Z`);
  await quiet('am Tag danach');
});
