// Frageformate (Phase 8) mit zwei Geräten über die Oberfläche – gegen den Build mit Testkapitel (Projekt
// "webkit-chapters"). Das Testkapitel beginnt mit je einer Frage jeder neuen Antwortart (scripts/test-chapter.ts):
// Dies oder das, Wer von uns, Skala, Rangliste, Satz vollenden. Jede wird von beiden gespielt; a tippt richtig,
// b daneben. Eingabe und Aufdeckung jeder Art gehen durch die Sichtprüfung.
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Content, KnowMeTask } from '../shared/content-schema.ts';
import { closePhones, finishChapter, nextTask, openTab, openTabPastMilestone, openTask, pair, type Phone, refresh, SAFE_AREA, taskCard, tomorrow } from './phones.ts';
import { checkScreen } from './screen-checks.ts';

test.afterEach(closePhones);

const content = JSON.parse(await readFile('generated-next/content.json', 'utf8')) as Content;
const two = content.chapters[1]!;
const spec = (kind: string): KnowMeTask => {
  const found = two.tasks.find((t): t is KnowMeTask => t.type === 'knowme' && t.id === `t2-knowme-${kind}`);
  if (!found) throw new Error(`Testkapitel ohne Frage ${kind}`);
  return found;
};

/** Was ein Gerät eingibt: die eigene Antwort und der Tipp, je als Handgriffe auf seinem Feld. */
type Fill = (field: ReturnType<Page['getByTestId']>) => Promise<void>;
const radio =
  (name: string): Fill =>
  (field) =>
    field.getByRole('radio', { name, exact: true }).click();
const ranking =
  (...items: string[]): Fill =>
  async (field) => {
    for (const item of items) await field.getByRole('button', { name: item, exact: true }).click();
  };
const typed =
  (text: string): Fill =>
  (field) =>
    field.locator('input').fill(text);

async function answer(page: Page, own: Fill, guess: Fill, screenshot?: string): Promise<void> {
  await own(page.getByTestId('knowme-own'));
  await guess(page.getByTestId('knowme-guess'));
  if (screenshot) await checkScreen(page, screenshot);
  await page.getByRole('button', { name: 'Lock it in' }).click();
}

/** Beide Geräte stehen am Anfang von Kapitel 2, auf Today. */
async function chapterTwo(browser: Parameters<typeof pair>[0]): Promise<{ a: Phone; b: Phone }> {
  const { a, b } = await pair(browser, { safeArea: SAFE_AREA });
  await finishChapter(a);
  await tomorrow([a, b]);
  for (const { page } of [a, b]) {
    await refresh(page);
    await openTab(page, 'Today');
  }
  return { a, b };
}

/** Lässt die nächste Aufgabe erscheinen und holt sie auf beide Geräte. */
async function next(a: Phone, b: Phone, taskId: string): Promise<void> {
  await nextTask(a);
  for (const { page } of [a, b]) {
    await refresh(page);
    await expect(taskCard(page)).toHaveAttribute('data-task', taskId);
  }
}

/** Die Aufdeckung genau dieser Frage – offene Entscheidungen aus Kapitel 1 stehen zu Recht daneben. */
const reveal = (page: Page, taskId: string) => page.locator(`[data-testid="reveal"][data-task="${taskId}"]`);

test('jede neue Antwortart: Eingabe, Abgabe, Aufdecken mit den richtigen Herzen', async ({ browser }) => {
  test.setTimeout(180_000);
  const { a, b } = await chapterTwo(browser);

  // Dies oder das: zwei Karten. a sagt die erste, tippt die zweite; b sagt die zweite, tippt die zweite.
  const either = spec('either');
  if (either.answer.kind !== 'choice') throw new Error('Dies oder das ist eine Auswahl');
  const [first, second] = either.answer.options as [string, string];
  await expect(taskCard(a.page)).toHaveAttribute('data-answer', 'either');
  await expect(a.page.getByText('This or that?')).toBeVisible();
  await answer(a.page, radio(first), radio(second), 'format-either-input');
  await refresh(b.page);
  await answer(b.page, radio(second), radio(second));
  await expect(reveal(b.page, either.id).getByTestId('reveal-mine')).toContainText(second);
  await expect(reveal(b.page, either.id).getByTestId('heart')).toHaveCount(1);
  await refresh(a.page);
  await expect(reveal(a.page, either.id).getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(1);
  await checkScreen(a.page, 'format-either-reveal');

  // Wer von uns: Namen und "Both of us". a meint Bao, tippt "beide"; b meint beide, tippt Ada.
  await next(a, b, spec('who').id);
  await expect(a.page.getByTestId('knowme-own').getByRole('radio')).toHaveText(['Ada', 'Bao', 'Both of us']);
  await expect(b.page.getByTestId('knowme-own').getByRole('radio')).toHaveText(['Bao', 'Ada', 'Both of us']);
  await answer(a.page, radio('Bao'), radio('Both of us'), 'format-who-input');
  await refresh(b.page);
  await answer(b.page, radio('Both of us'), radio('Ada'));
  await expect(reveal(b.page, spec('who').id).getByTestId('reveal-theirs')).toContainText('Ada said');
  await expect(reveal(b.page, spec('who').id).getByTestId('reveal-theirs').locator('.answer')).toHaveText('Bao');
  await expect(reveal(b.page, spec('who').id).getByTestId('reveal-mine').locator('.answer')).toHaveText('Both of us');
  await refresh(a.page);
  await expect(reveal(a.page, spec('who').id).getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(1);
  await expect(reveal(a.page, spec('who').id).getByTestId('reveal-mine').getByTestId('heart')).toHaveCount(0);
  await checkScreen(b.page, 'format-who-reveal');

  // Skala: a sagt 3 und tippt 9; b sagt 8 (1 daneben zählt) und tippt 5 (2 daneben zählt nicht).
  const scale = spec('scale');
  if (scale.answer.kind !== 'scale') throw new Error('Skala erwartet');
  await next(a, b, scale.id);
  await expect(a.page.getByTestId('knowme-own')).toContainText(scale.answer.low);
  await expect(a.page.getByTestId('knowme-own')).toContainText(scale.answer.high);
  await expect(a.page.getByTestId('knowme-own').getByRole('radio')).toHaveCount(10);
  await answer(a.page, radio('3'), radio('9'), 'format-scale-input');
  await refresh(b.page);
  await answer(b.page, radio('8'), radio('5'));
  await expect(reveal(b.page, scale.id).getByTestId('reveal-mine')).toContainText('8 of 10');
  await expect(reveal(b.page, scale.id).getByTestId('reveal-mine').getByTestId('heart')).toHaveCount(1);
  await expect(reveal(b.page, scale.id).getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(0);
  await checkScreen(b.page, 'format-scale-reveal');

  // Rangliste: Antippen der Reihe nach. a: 3,1,2,4 und tippt 2,1,3,4 bei b; b: 2,4,1,3 und tippt 1,3,2,4 bei a.
  const rank = spec('rank');
  if (rank.answer.kind !== 'rank') throw new Error('Rangliste erwartet');
  const [r1, r2, r3, r4] = rank.answer.items as [string, string, string, string];
  await next(a, b, rank.id);
  // Antippen, wieder herausnehmen: die übrigen rücken auf.
  const ownA = a.page.getByTestId('knowme-own');
  await ranking(r1, r2)(ownA);
  await ownA.getByRole('button', { name: r1, exact: true }).click();
  await expect(ownA.getByRole('button', { name: r2, exact: true })).toHaveAttribute('data-place', '1');
  await ownA.getByRole('button', { name: r2, exact: true }).click();
  await expect(a.page.getByRole('button', { name: 'Lock it in' })).toBeDisabled();
  await answer(a.page, ranking(r3, r1, r2, r4), ranking(r2, r1, r3, r4), 'format-rank-input');
  await refresh(b.page);
  await answer(b.page, ranking(r2, r4, r1, r3), ranking(r1, r3, r2, r4));
  // a's Tipp bei b: r2,r1,r3,r4 gegen r2,r4,r1,r3 – nur Platz 1 stimmt, das ist ein Herz.
  await expect(reveal(b.page, rank.id).getByTestId('reveal-mine')).toContainText(`${r2} › ${r4} › ${r1} › ${r3}`);
  await expect(reveal(b.page, rank.id).getByTestId('reveal-mine').getByTestId('places')).toHaveText('1 of 4 places match.');
  await expect(reveal(b.page, rank.id).getByTestId('reveal-mine').getByTestId('heart')).toHaveCount(1);
  // b's Tipp bei a: r1,r3,r2,r4 gegen r3,r1,r2,r4 – Plätze 3 und 4.
  await expect(reveal(b.page, rank.id).getByTestId('reveal-theirs').getByTestId('places')).toHaveText('2 of 4 places match.');
  await expect(reveal(b.page, rank.id).getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(0);
  await checkScreen(b.page, 'format-rank-reveal');

  // Satz vollenden: frei getippt, Entscheidung beim Aufdecken.
  const sentence = spec('sentence');
  await next(a, b, sentence.id);
  await expect(a.page.getByText('Finish the sentence', { exact: true })).toBeVisible();
  await answer(a.page, typed('pancakes'), typed('a long walk'), 'format-sentence-input');
  await refresh(b.page);
  await answer(b.page, typed('a long walk'), typed('coffee'));
  // Die fünfte Aufgabe erreicht Meilenstein 5: Dessen Szene liegt erst über Today.
  await openTabPastMilestone(b.page, 'Today');
  await expect(reveal(b.page, sentence.id).getByRole('button', { name: 'Yes, that counts' })).toBeVisible();
  await refresh(a.page);
  await openTabPastMilestone(a.page, 'Today');
  await reveal(a.page, sentence.id).getByRole('button', { name: 'Yes, that counts' }).click();
  await refresh(b.page);
  await expect(reveal(b.page, sentence.id).getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(1);
  await checkScreen(b.page, 'format-sentence-reveal');
});

test('angefangene Eingaben überstehen einen Neustart der App – auch eine halbe Rangliste', async ({ browser }) => {
  const { a, b } = await chapterTwo(browser);
  await openTask([a, b], spec('who').id);
  await radio('Both of us')(a.page.getByTestId('knowme-own'));
  await restart(a.page);
  await expect(a.page.getByTestId('knowme-own').getByRole('radio', { name: 'Both of us' })).toHaveAttribute('aria-checked', 'true');

  const rank = spec('rank');
  if (rank.answer.kind !== 'rank') throw new Error('Rangliste erwartet');
  const [r1, r2] = rank.answer.items as [string, string];
  await openTask([a, b], rank.id);
  await ranking(r2, r1)(a.page.getByTestId('knowme-guess'));
  await restart(a.page);
  const guess = a.page.getByTestId('knowme-guess');
  await expect(guess.getByRole('button', { name: r2, exact: true })).toHaveAttribute('data-place', '1');
  await expect(guess.getByRole('button', { name: r1, exact: true })).toHaveAttribute('data-place', '2');
  await expect(guess.locator('[data-place=""]')).toHaveCount(2);
});

/** Die App neu laden, wie nach dem Beenden durch iOS, und zurück zu Today. */
async function restart(page: Page): Promise<void> {
  await page.reload();
  await openTab(page, 'Today');
}
