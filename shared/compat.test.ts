// Die Sicht, die die vorige App-Version liest – eingefroren als Abschrift von shared/model.ts vor Phase 7
// (Commit 0bc3b49). Installierte Apps sprechen bis zum Tippen auf "Update" mit dem neueren Worker: Die Sicht
// darf deshalb nur wachsen. Entfällt oder ändert sich ein Feld, scheitert schon der Typecheck hier.
import { expect, it } from 'vitest';
import generated from '../generated/content-rules.json';
import type { RulesContent } from './content-schema.ts';
import type { HouseView, KnowMeAnswer as CurrentAnswer } from './model.ts';
import { createHouse, joinHouse } from './rules.ts';
import { deriveView } from './view.ts';

type Slot = 'a' | 'b';
type KnowMeAnswer = { kind: 'choice'; option: number } | { kind: 'text'; text: string };
interface KnowMeSubmission {
  own: KnowMeAnswer;
  guess: KnowMeAnswer;
}
type TaskProgress =
  | { type: 'puzzle'; solvedBy: Slot | null }
  | { type: 'knowme'; submissions: Partial<Record<Slot, KnowMeSubmission>>; hearts: Slot[]; judged: Slot[] }
  | { type: 'reallife'; confirmedBy: Slot[] };
type TaskProgressView =
  | Exclude<TaskProgress, { type: 'knowme' }>
  | { type: 'knowme'; mine: KnowMeSubmission | null; theirsSubmitted: boolean; theirs: KnowMeSubmission | null; hearts: Slot[]; judged: Slot[] };
interface OldHouseView {
  houseId: string;
  you: Slot;
  players: { a: { name: string; joinedAt: string }; b: { name: string; joinedAt: string } | null };
  pairingCode: string | null;
  today: string;
  chapter: number;
  task: { taskId: string; availableOn: string; completedAt: string | null; progress: TaskProgressView } | null;
  nextTaskOn: string | null;
  done: { taskId: string; completedAt: string; progress: TaskProgress }[];
  buildTurns: { n: number; chooser: Slot; offer: string[]; chosen: string | null; placedAt: string | null }[];
  placements: { pieceId: string; spotId: string }[];
  milestones: { at: number; reachedAt: string; decoPiece: string | null; seenBy: Slot[] }[];
  coupons: {
    id: string;
    from: Slot;
    to: Slot;
    milestone: number;
    state: 'veiled' | 'unlocked' | 'redeemed';
    redeemRequestedAt: string | null;
    redeemedAt: string | null;
    kind: 'fixed' | 'secret';
    text: string | null;
  }[];
}

/**
 * Die erlaubten Erweiterungen: neue Antwortarten (who, scale, rank; Phase 8) und der Fortschritt von Notiz- und
 * Foto-Aufgaben (share; Phase 9). Beide stehen nur in Aufgaben späterer Kapitel; die vorige App liest Fortschritt
 * und Antworten ausschließlich über die Aufgaben ihres eigenen Bündels und kennt solche Aufgaben nicht. Dass
 * Kapitel 1 nur choice und text nutzt und keine share-Aufgabe hat, belegen die Tests unten.
 */
type OldAnswers<T> = T extends CurrentAnswer
  ? Extract<T, { kind: 'choice' | 'text' }>
  : T extends { type: 'share' }
    ? never
    : T extends object
      ? { [K in keyof T]: OldAnswers<T[K]> }
      : T;

/** Kompiliert nur, solange die heutige Sicht alles enthält, was die vorige App erwartet. */
const asOld = (view: OldAnswers<HouseView>): OldHouseView => view;

it('die heutige Sicht ist für die vorige App-Version lesbar – sie hat nur Felder dazubekommen', () => {
  const content = generated as unknown as RulesContent;
  const ctx = { content, now: '2026-12-06T10:00:00.000Z' };
  const view = asOld(deriveView(joinHouse(createHouse('h', 'Ada', ctx), 'Bao', ctx)!, 'b', { ...ctx, pairingCode: 'X' }) as OldAnswers<HouseView>);
  expect(view.players.b?.name).toBe('Bao');
});

it('Fragen in Kapitel 1 nutzen nur die Antwortarten, die die vorige App-Version kennt', () => {
  const content = generated as unknown as RulesContent;
  const kinds = content.chapters.filter((c) => c.number === 1).flatMap((c) => c.tasks.flatMap((t) => (t.type === 'knowme' ? [t.answer.kind] : [])));
  expect(kinds.length).toBeGreaterThan(0);
  expect(new Set(kinds)).toEqual(new Set(['choice', 'text']));
});

it('Kapitel 1 hat keine Notiz- oder Foto-Aufgabe – deren Fortschritt sieht die vorige App-Version nie', () => {
  const content = generated as unknown as RulesContent;
  const types = new Set(content.chapters.filter((c) => c.number === 1).flatMap((c) => c.tasks.map((t) => t.type)));
  expect(types.has('share')).toBe(false);
  expect(types).toEqual(new Set(['puzzle', 'knowme', 'reallife']));
});
