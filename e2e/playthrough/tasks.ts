// Die Aufgabenarten des Durchlaufs, je ein Helfer: Frage, Notiz oder Foto, Aufgabe im echten Leben. Jeder spielt die
// Aufgabe auf beiden Geräten über die Oberfläche und prüft unterwegs, was sichtbar sein darf – und was noch nicht.
// `clear` geht an einer Meilenstein-Szene vorbei, falls sie über der App liegt (sie erscheint mit dem letzten Schritt
// der Aufgabe und deckt Today zu).
import { expect } from '@playwright/test';
import type { KnowMeTask, RealLifeTask, ShareTask } from '../../shared/content-schema.ts';
import { isFree } from '../../shared/knowme.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { Slot } from '../../shared/model.ts';
import { choosePhoto, expectShrunkPhotos, type Shape } from './photos.ts';
import { answerLabel, answerQuestion, expectReveal, judge, NAMES, planQuestion, revealOf } from './questions.ts';
import { catchUp, type Contribution, OTHER, phoneOf, type Run, SLOTS } from './run.ts';
import { sampleText } from './texts.ts';

/** `expected`: Die Aufgabe ist für dieses Gerät erledigt – liegt ein Meilenstein darauf, ist die Szene gleich da und wird abgewartet. */
export type ClearScene = (slot: Slot, expected?: boolean) => Promise<void>;

const SHAPES: Shape[] = ['landscape', 'portrait', 'square'];

// ---------------------------------------------------------------- Fragen

export async function playQuestion(run: Run, spec: KnowMeTask, clear: ClearScene): Promise<void> {
  const plan = planQuestion(spec, run.n);
  run.questions.set(spec.id, plan);
  // Wer zuerst antwortet, wechselt von Aufgabe zu Aufgabe.
  const first: Slot = run.n % 2 === 1 ? 'a' : 'b';
  const second = OTHER[first];
  const [one, two] = [phoneOf(run, first).page, phoneOf(run, second).page];
  const free = isFree(spec.answer);
  const [mine, theirs] = [plan.entries[first], plan.entries[second]];

  await answerQuestion(one, spec, mine);
  await expect(one.getByTestId('task-waiting')).toBeVisible();
  await expect(one.getByTestId('task')).toContainText(`You said ${answerLabel(spec, mine.own)} and guessed ${answerLabel(spec, mine.guess)} for ${NAMES[second]}.`);

  // Der zweite erfährt nur, dass der erste abgegeben hat – bei frei getippten Antworten steht nichts davon auf seinem Gerät.
  await catchUp(two, () => expect(two.getByTestId('partner-in')).toContainText(`${NAMES[first]} has already answered.`, { timeout: 1500 }));
  await expect(revealOf(two, spec.id)).toHaveCount(0);
  if (free) {
    for (const answer of [mine.own, mine.guess]) await expect(two.locator('main')).not.toContainText(answerLabel(spec, answer));
  }

  run.closing = true;
  await answerQuestion(two, spec, theirs);
  await clear(second, true);
  await expectReveal(two, spec, plan, second, !free);

  if (!free) {
    await catchUp(one, async () => {
      await clear(first, true);
      await expectReveal(one, spec, plan, first, true);
    });
    return;
  }

  // Frei getippt: Wer geantwortet hat, entscheidet, ob der Tipp des anderen zählt – erst der zweite, dann der erste.
  await expect(revealOf(two, spec.id)).toContainText(`Does ${NAMES[first]}'s guess count?`);
  await judge(two, spec.id, plan.accepts[second]);
  await expect(revealOf(two, spec.id).getByText("Saved on this phone. It's on its way.")).toHaveCount(0);
  await catchUp(one, async () => {
    await clear(first, true);
    await expectReveal(one, spec, plan, first, false);
    await expect(revealOf(one, spec.id)).toContainText(`Does ${NAMES[second]}'s guess count?`, { timeout: 1500 });
  });
  await judge(one, spec.id, plan.accepts[first]);
  await expect(revealOf(one, spec.id).getByText("Saved on this phone. It's on its way.")).toHaveCount(0);
  for (const [slot, page] of [[first, one], [second, two]] as const) {
    await catchUp(page, async () => {
      await clear(slot, true);
      await expectReveal(page, spec, plan, slot, true);
      await expect(revealOf(page, spec.id).getByRole('button')).toHaveCount(0, { timeout: 1500 });
    });
  }
}

// ---------------------------------------------------------------- Notiz und Foto

/** Das Ergebnis dieser Aufgabe (Today, unter der erledigten Aufgabe). */
const sharedCard = (run: Run, slot: Slot, taskId: string) => phoneOf(run, slot).page.locator(`[data-testid="shared"][data-task="${taskId}"]`);

export async function playShare(run: Run, spec: ShareTask, clear: ClearScene): Promise<void> {
  const contributors: Slot[] = spec.doer === 'both' ? SLOTS : [spec.doer];
  // Wer zuerst schickt, wechselt von Aufgabe zu Aufgabe.
  const order = run.n % 2 === 1 ? contributors : [...contributors].reverse();
  const passive = SLOTS.filter((slot) => !contributors.includes(slot));
  const entries: Partial<Record<Slot, Contribution>> = {};
  run.shared.set(spec.id, entries);

  // Wer nichts beiträgt, sieht den Hinweis und keinen Knopf zum Abschicken.
  for (const slot of passive) {
    const page = phoneOf(run, slot).page;
    await expect(page.getByTestId('task-for-partner')).toContainText(`${NAMES[OTHER[slot]]} sends this one to you.`);
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  }

  for (const [index, slot] of order.entries()) {
    const page = phoneOf(run, slot).page;
    const other = OTHER[slot];
    const seed = run.n * 10 + index;
    const entry: Contribution =
      spec.kind === 'photo'
        ? { shape: SHAPES[(run.n + index) % SHAPES.length]!, text: (run.n + index) % 2 === 0 ? sampleText(seed, LIMITS.captionLength, { full: run.n % 4 === 0 }) : null }
        : { shape: null, text: sampleText(seed, LIMITS.noteLength, { lines: true, full: run.n % 4 === 1 }) };

    if (index > 0) {
      // Der zweite sieht, dass der erste geschickt hat – aber noch nichts davon.
      await catchUp(page, () => expect(page.getByTestId('partner-in')).toContainText(`${NAMES[other]} has already sent theirs.`, { timeout: 1500 }));
      await expect(page.locator('[data-testid="photo"]')).toHaveCount(0);
      const hidden = entries[other]?.text;
      if (hidden) await expect(page.locator('main')).not.toContainText(hidden);
    }

    if (spec.kind === 'photo') {
      await choosePhoto(page, seed + 1, entry.shape!);
      await expect(page.locator('[data-testid="task"] [data-testid="photo"] img')).toBeVisible();
      if (entry.text) await page.getByTestId('share-text').locator('input').fill(entry.text);
    } else {
      await page.getByTestId('share-text').locator('textarea').fill(entry.text!);
    }
    if (index === order.length - 1) run.closing = true;
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    entries[slot] = entry;
    await clear(slot);

    if (index < order.length - 1) {
      // Abgeschickt, aber noch nicht für beide: nur der eigene Beitrag steht da.
      await expect(page.getByTestId('task-waiting')).toBeVisible();
      if (entry.text) await expect(page.getByTestId('share-mine')).toContainText(entry.text);
      await expect(sharedCard(run, slot, spec.id)).toHaveCount(0);
    }
  }

  // Erledigt: Beide sehen das Ergebnis mit allen Beiträgen, der eigene zuerst.
  for (const slot of SLOTS) {
    const page = phoneOf(run, slot).page;
    await catchUp(page, async () => {
      await clear(slot);
      await expect(sharedCard(run, slot, spec.id)).toBeVisible({ timeout: 1500 });
    });
    const card = sharedCard(run, slot, spec.id);
    const sent = contributors;
    await expect(card.getByTestId('shared-entry')).toHaveCount(sent.length);
    // Der eigene Beitrag steht zuerst.
    const mineFirst = sent.includes(slot) ? [slot, ...sent.filter((s) => s !== slot)] : sent;
    await expect.poll(() => card.getByTestId('shared-entry').evaluateAll((list) => list.map((element) => element.getAttribute('data-slot')))).toEqual(mineFirst);
    for (const contributor of sent) {
      const entry = card.locator(`[data-testid="shared-entry"][data-slot="${contributor}"]`);
      await expect(entry.locator('.who')).toHaveText(contributor === slot ? 'You' : NAMES[contributor]);
      const text = entries[contributor]?.text;
      if (text) await expect(entry).toContainText(text);
    }
    const shapes = sent.flatMap((contributor) => entries[contributor]?.shape ?? []);
    await expectShrunkPhotos(page, `[data-testid="shared"][data-task="${spec.id}"]`, shapes);
  }
}

// ---------------------------------------------------------------- Aufgaben im echten Leben

export async function playRealLife(run: Run, spec: RealLifeTask, clear: ClearScene): Promise<void> {
  const confirm = (slot: Slot) => phoneOf(run, slot).page.getByRole('button', { name: spec.doer === 'both' ? 'We did it' : 'It arrived' });
  // Wer bestätigt: bei "both" beide, sonst der, der nicht ausführt.
  const receivers: Slot[] = spec.doer === 'both' ? SLOTS : [OTHER[spec.doer]];

  // Wer nicht bestätigt, hat keinen Knopf – nur den Hinweis, dass es seine Aufgabe ist.
  for (const slot of SLOTS.filter((s) => !receivers.includes(s))) {
    const page = phoneOf(run, slot).page;
    await expect(confirm(slot)).toHaveCount(0);
    await expect(page.getByTestId('task')).toContainText('yours to do');
  }

  const order = run.n % 2 === 1 ? receivers : [...receivers].reverse();
  for (const [index, slot] of order.entries()) {
    const page = phoneOf(run, slot).page;
    if (index > 0) await catchUp(page, () => expect(page.getByTestId('partner-confirmed')).toContainText(NAMES[order[0]!], { timeout: 1500 }));
    if (index === order.length - 1) run.closing = true;
    await confirm(slot).click();
    await clear(slot);
    if (index < order.length - 1) {
      await expect(page.getByTestId('task-waiting')).toContainText(NAMES[OTHER[slot]]);
      await expect(page.getByTestId('task-done')).toHaveCount(0);
    } else {
      await expect(page.getByTestId('task-done')).toBeVisible();
    }
  }
  for (const slot of SLOTS) {
    await catchUp(phoneOf(run, slot).page, async () => {
      await clear(slot);
      await expect(phoneOf(run, slot).page.getByTestId('task-done')).toBeVisible({ timeout: 1500 });
    });
  }
}
