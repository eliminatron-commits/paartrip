// Fragen (Kennst-du-mich) im Durchlauf: Aus der Saat der Aufgabe entsteht ein Plan – eigene Antwort und Tipp beider
// Spieler, mal treffend, mal daneben, bei frei getippten dazu, wer den Tipp des anderen gelten lässt. Der Plan wird
// über die Oberfläche eingegeben; erwartet wird beim Aufdecken, was er sagt (die Herzen rechnet `hit` aus shared/).
import { expect, type Locator, type Page } from '@playwright/test';
import type { KnowMeTask } from '../../shared/content-schema.ts';
import { hit, isFree, RANK_ITEMS, SCALE_MAX, SCALE_TOLERANCE, samePlaces, type WhoPick } from '../../shared/knowme.ts';
import type { KnowMeAnswer, Slot } from '../../shared/model.ts';
import { below, rng, shuffled } from './pick.ts';
import { sampleText } from './texts.ts';

const OTHER: Record<Slot, Slot> = { a: 'b', b: 'a' };
export const NAMES: Record<Slot, string> = { a: 'Ada', b: 'Bao' };

export interface Entry {
  own: KnowMeAnswer;
  guess: KnowMeAnswer;
}

export interface Plan {
  entries: Record<Slot, Entry>;
  /** Bei frei getippten Antworten: wer den Tipp des anderen gelten lässt (sonst nie gefragt). */
  accepts: Record<Slot, boolean>;
  /** Ein Herz für den Tipp dieses Spielers: bei Auswahl, Wer, Skala und Rangliste trifft er, bei frei getippten zählt er. */
  hearts: Record<Slot, boolean>;
}

/** Eine eigene Antwort dieser Art. */
function ownAnswer(spec: KnowMeTask['answer'], next: () => number, seed: number): KnowMeAnswer {
  switch (spec.kind) {
    case 'choice':
      return { kind: 'choice', option: below(next, spec.options.length) };
    case 'who':
      return { kind: 'who', who: (['a', 'b', 'both'] as const)[below(next, 3)]! };
    case 'scale':
      return { kind: 'scale', value: 1 + below(next, SCALE_MAX) };
    case 'rank':
      return { kind: 'rank', order: shuffled(next, spec.items.map((_, i) => i)) };
    case 'text':
    case 'sentence':
      return { kind: 'text', text: sampleText(seed + below(next, 1000), spec.maxLength, { full: next() < 0.3 }) };
  }
}

/** Ein Tipp auf die Antwort des anderen: mit `right` trifft er (zählt bei dieser Art), sonst liegt er daneben. */
function guessAt(spec: KnowMeTask['answer'], other: KnowMeAnswer, right: boolean, next: () => number, seed: number): KnowMeAnswer {
  switch (spec.kind) {
    case 'choice': {
      if (other.kind !== 'choice') throw new Error('Auswahl erwartet');
      if (right) return other;
      return { kind: 'choice', option: (other.option + 1 + below(next, spec.options.length - 1)) % spec.options.length };
    }
    case 'who': {
      if (other.kind !== 'who') throw new Error('Wer erwartet');
      if (right) return other;
      const rest = (['a', 'b', 'both'] as WhoPick[]).filter((pick) => pick !== other.who);
      return { kind: 'who', who: rest[below(next, rest.length)]! };
    }
    case 'scale': {
      if (other.kind !== 'scale') throw new Error('Skala erwartet');
      const values = Array.from({ length: SCALE_MAX }, (_, i) => i + 1).filter((v) => (Math.abs(v - other.value) <= SCALE_TOLERANCE) === right);
      return { kind: 'scale', value: values[below(next, values.length)]! };
    }
    case 'rank': {
      if (other.kind !== 'rank') throw new Error('Rangliste erwartet');
      // Trifft, wenn Platz 1 stimmt – die übrigen Plätze dürfen beliebig sein.
      let order = shuffled(next, other.order);
      while ((order[0] === other.order[0]) !== right) order = shuffled(next, other.order);
      return { kind: 'rank', order };
    }
    case 'text':
    case 'sentence':
      return { kind: 'text', text: sampleText(seed + 500 + below(next, 1000), spec.maxLength, { full: next() < 0.2 }) };
  }
}

/** Der Plan dieser Frage; `seed` ist die Nummer der Aufgabe. */
export function planQuestion(spec: KnowMeTask, seed: number): Plan {
  const next = rng(seed * 104729 + 7);
  const own: Record<Slot, KnowMeAnswer> = { a: ownAnswer(spec.answer, next, seed), b: ownAnswer(spec.answer, next, seed + 50) };
  // Mal treffen beide, mal einer, mal keiner (ein Viertel der Fragen: beide daneben).
  const right: Record<Slot, boolean> = { a: next() < 0.6, b: next() < 0.6 };
  const guess: Record<Slot, KnowMeAnswer> = {
    a: guessAt(spec.answer, own.b, right.a, next, seed + 100),
    b: guessAt(spec.answer, own.a, right.b, next, seed + 200),
  };
  const entries: Record<Slot, Entry> = { a: { own: own.a, guess: guess.a }, b: { own: own.b, guess: guess.b } };
  // Frei getippt: Wer geantwortet hat, entscheidet über den Tipp des anderen.
  const accepts: Record<Slot, boolean> = { a: next() < 0.5, b: next() < 0.5 };
  const hearts: Record<Slot, boolean> = isFree(spec.answer)
    ? { a: accepts.b, b: accepts.a }
    : { a: hit(guess.a, own.b), b: hit(guess.b, own.a) };
  return { entries, accepts, hearts };
}

/** Wie die Oberfläche eine Antwort nennt. */
export function answerLabel(spec: KnowMeTask, answer: KnowMeAnswer): string {
  switch (answer.kind) {
    case 'text':
      return answer.text;
    case 'choice':
      return spec.answer.kind === 'choice' ? spec.answer.options[answer.option]! : '';
    case 'who':
      return answer.who === 'both' ? 'Both of us' : NAMES[answer.who];
    case 'scale':
      return `${answer.value} of ${SCALE_MAX}`;
    case 'rank':
      return spec.answer.kind === 'rank' ? answer.order.map((i) => (spec.answer as { items: string[] }).items[i]).join(' › ') : '';
  }
}

/** Gibt eine Antwort in ein Feld der Frage ein (`knowme-own` bzw. `knowme-guess`). */
async function enter(field: Locator, spec: KnowMeTask, answer: KnowMeAnswer): Promise<void> {
  switch (answer.kind) {
    case 'text':
      await field.locator('input').fill(answer.text);
      return;
    case 'choice':
      if (spec.answer.kind !== 'choice') throw new Error('Auswahl erwartet');
      await field.getByRole('radio', { name: spec.answer.options[answer.option]!, exact: true }).click();
      return;
    case 'who':
      await field.getByRole('radio', { name: answer.who === 'both' ? 'Both of us' : NAMES[answer.who], exact: true }).click();
      return;
    case 'scale':
      await field.getByRole('radio', { name: String(answer.value), exact: true }).click();
      return;
    case 'rank':
      if (spec.answer.kind !== 'rank') throw new Error('Rangliste erwartet');
      for (const index of answer.order) await field.getByRole('button', { name: spec.answer.items[index]!, exact: true }).click();
      return;
  }
}

/** Eigene Antwort und Tipp eingeben und abgeben. Erwartet das Formular der Frage auf Today. */
export async function answerQuestion(page: Page, spec: KnowMeTask, entry: Entry): Promise<void> {
  await enter(page.getByTestId('knowme-own'), spec, entry.own);
  await enter(page.getByTestId('knowme-guess'), spec, entry.guess);
  await page.getByRole('button', { name: 'Lock it in' }).click();
}

/** Die Aufdeckung dieser Frage (offene Entscheidungen früherer Aufgaben stehen zu Recht daneben). */
export const revealOf = (page: Page, taskId: string): Locator => page.locator(`[data-testid="reveal"][data-task="${taskId}"]`);

/**
 * Prüft die aufgedeckte Frage aus der Sicht von `slot`: beide Antworten und beide Tipps, die Herzen, bei der Rangliste
 * die Plätze. Bei frei getippten erst, wenn über beide Tipps entschieden ist (`decided`).
 */
export async function expectReveal(page: Page, spec: KnowMeTask, plan: Plan, slot: Slot, decided: boolean): Promise<void> {
  const reveal = revealOf(page, spec.id);
  const me = plan.entries[slot];
  const they = plan.entries[OTHER[slot]];
  await expect(reveal).toBeVisible();
  await expect(reveal.getByTestId('reveal-mine').locator('.answer')).toHaveText(answerLabel(spec, me.own));
  await expect(reveal.getByTestId('reveal-theirs').locator('.answer')).toHaveText(answerLabel(spec, they.own));
  await expect(reveal.getByTestId('reveal-theirs')).toContainText(`You guessed: ${answerLabel(spec, me.guess)}`);
  await expect(reveal.getByTestId('reveal-mine')).toContainText(`${NAMES[OTHER[slot]]} guessed: ${answerLabel(spec, they.guess)}`);
  if (!decided) return;
  // Ein Herz bei "They said" heißt: mein Tipp traf; bei "You said": der Tipp des anderen traf.
  await expect(reveal.getByTestId('reveal-theirs').getByTestId('heart')).toHaveCount(plan.hearts[slot] ? 1 : 0);
  await expect(reveal.getByTestId('reveal-mine').getByTestId('heart')).toHaveCount(plan.hearts[OTHER[slot]] ? 1 : 0);
  if (spec.answer.kind === 'rank') {
    const order = (answer: KnowMeAnswer): number[] => (answer.kind === 'rank' ? answer.order : []);
    const text = (count: number) => (count === RANK_ITEMS ? 'Every place matches.' : count === 0 ? 'No place matches.' : `${count} of ${RANK_ITEMS} places match.`);
    await expect(reveal.getByTestId('reveal-mine').getByTestId('places')).toHaveText(text(samePlaces(order(me.own), order(they.guess))));
    await expect(reveal.getByTestId('reveal-theirs').getByTestId('places')).toHaveText(text(samePlaces(order(they.own), order(me.guess))));
  }
}

/** Wer geantwortet hat, entscheidet über den Tipp des anderen (nur frei getippte Fragen). */
export async function judge(page: Page, taskId: string, counts: boolean): Promise<void> {
  await revealOf(page, taskId)
    .getByRole('button', { name: counts ? 'Yes, that counts' : 'Not quite' })
    .click();
}
