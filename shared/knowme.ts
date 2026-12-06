// Kennst-du-mich: die Antwortarten einer Frage und wann ein Tipp zählt. Reine Funktionen für Regeln, Oberfläche
// und Tests. Die Antwortart steht in den Inhalten (`answer.kind`), eine Abgabe muss zu ihr passen.
//
// Antwortarten (Frageformate, mit dem Nutzer abgestimmt am 2026-12-06):
// - choice:   eine von 2–6 Antworten; mit genau zwei zeigt die App sie als "Dies oder das".
// - text:     frei getippt; ob der Tipp zählt, entscheidet, wer geantwortet hat (knowme.judge).
// - sentence: "Satz vollenden" – die Frage ist der Satzanfang, frei getippt wie text.
// - who:      "Wer von uns eher …?" – a, b oder beide. Gespeichert ist der Spieler, nicht "ich"/"du".
// - scale:    Skala 1–10 mit Beschriftung der Enden; ein Tipp zählt bis 1 daneben.
// - rank:     vier Dinge der Reihe nach; ein Tipp zählt, wenn Platz 1 stimmt.
import type { KnowMeTask } from './content-schema.ts';
import type { KnowMeAnswer, Slot } from './model.ts';

export type AnswerSpec = KnowMeTask['answer'];

/** Höchster Wert der Skala; der niedrigste ist 1. */
export const SCALE_MAX = 10;
/** So weit darf ein Tipp auf der Skala danebenliegen und zählt trotzdem (Wunsch des Nutzers: bis 1 daneben). */
export const SCALE_TOLERANCE = 1;
/** So viele Dinge sortiert eine Rangliste. */
export const RANK_ITEMS = 4;

export type WhoPick = Slot | 'both';
export const WHO_PICKS: readonly WhoPick[] = ['a', 'b', 'both'];

/** Frei getippt: Der Server vergleicht nicht, wer geantwortet hat, entscheidet über den Tipp (knowme.judge). */
export function isFree(spec: AnswerSpec): spec is Extract<AnswerSpec, { kind: 'text' | 'sentence' }> {
  return spec.kind === 'text' || spec.kind === 'sentence';
}

/** Ist `order` eine Reihenfolge aller `size` Dinge, jedes genau einmal? */
export function isOrder(order: readonly number[], size: number): boolean {
  return order.length === size && order.every((i) => Number.isInteger(i) && i >= 0 && i < size) && new Set(order).size === size;
}

/** Passt eine Antwort (eigene oder Tipp) zur Antwortart der Frage? */
export function fits(spec: AnswerSpec, answer: KnowMeAnswer): boolean {
  switch (spec.kind) {
    case 'choice':
      return answer.kind === 'choice' && Number.isInteger(answer.option) && answer.option >= 0 && answer.option < spec.options.length;
    case 'text':
    case 'sentence':
      return answer.kind === 'text' && answer.text.length <= spec.maxLength;
    case 'who':
      return answer.kind === 'who' && WHO_PICKS.includes(answer.who);
    case 'scale':
      return answer.kind === 'scale' && Number.isInteger(answer.value) && answer.value >= 1 && answer.value <= SCALE_MAX;
    case 'rank':
      return answer.kind === 'rank' && isOrder(answer.order, spec.items.length);
  }
}

/**
 * Zählt der Tipp auf die Antwort des anderen? Nur für Arten, die der Server selbst vergleicht; bei frei getippten
 * immer false (dort entscheidet knowme.judge).
 */
export function hit(guess: KnowMeAnswer, own: KnowMeAnswer): boolean {
  if (guess.kind === 'choice' && own.kind === 'choice') return guess.option === own.option;
  if (guess.kind === 'who' && own.kind === 'who') return guess.who === own.who;
  if (guess.kind === 'scale' && own.kind === 'scale') return Math.abs(guess.value - own.value) <= SCALE_TOLERANCE;
  if (guess.kind === 'rank' && own.kind === 'rank') return guess.order[0] === own.order[0];
  return false;
}

/** Wie viele Plätze zweier Ranglisten übereinstimmen (wird beim Aufdecken gezeigt). */
export function samePlaces(x: readonly number[], y: readonly number[]): number {
  return x.filter((item, place) => y[place] === item).length;
}
