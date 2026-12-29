// NUR FÜR TESTS: ein Stand in Höchstgröße – drei voll gespielte Kapitel (Kapitel 1 und 2 wie gespielt, das dritte nach
// seinem Plan), jeder frei getippte Text in Höchstlänge. Daran misst shared/share.test.ts, ob der
// Stand als eine gebundene Zeichenkette in D1 noch sicher unter der Grenze einer Anweisung bleibt.
import { LIMITS } from './limits.ts';
import type { BuildTurn, Coupon, DoneTask, HouseState, Placement, ReachedMilestone, Slot } from './model.ts';

interface ChapterPlan {
  number: number;
  /** Fragen mit frei getippter Antwort (der größte Fall). */
  questions: number;
  /** Notiz- oder Foto-Aufgaben, die beide machen, jeweils mit Notiz in Höchstlänge (größer als jede Bildunterschrift). */
  notes: number;
  puzzles: number;
  reallife: number;
  milestones: number;
  spots: number;
}

/**
 * Kapitel 1 (gespielt), Kapitel 2 (vom Nutzer gewählt, 2026-12-11: 60 Aufgaben, 12 Halte, 36 Fragen, 12 Notizen/Fotos, keine Rätsel, 12 echtes Leben; 27 Plätze – 70 bleibt als großzügige Obergrenze)
 * und Kapitel 3 (45 Aufgaben, 9 Halte, 24 Fragen, 12 Notizen/Fotos, 9 echtes Leben, 20 Plätze).
 */
export const PLANS: ChapterPlan[] = [
  { number: 1, questions: 10, notes: 0, puzzles: 12, reallife: 8, milestones: 6, spots: 34 },
  { number: 2, questions: 36, notes: 12, puzzles: 0, reallife: 12, milestones: 12, spots: 70 },
  { number: 3, questions: 24, notes: 12, puzzles: 0, reallife: 9, milestones: 9, spots: 20 },
];

const AT = '2027-01-04T11:00:00.000Z';

export function largestHouse(char: string): HouseState {
  const fill = (n: number) => char.repeat(n);
  const both: Slot[] = ['a', 'b'];
  let photo = 0;
  const chapters = PLANS.map((plan) => {
    const done: DoneTask[] = [];
    const add = (progress: DoneTask['progress']) => done.push({ taskId: `c${plan.number}-task-${String(done.length + 1).padStart(2, '0')}-with-a-name`, completedAt: AT, progress });
    for (let i = 0; i < plan.questions; i++) {
      const text = { kind: 'text', text: fill(LIMITS.knowMeTextLength) } as const;
      add({ type: 'knowme', submissions: { a: { own: text, guess: text }, b: { own: text, guess: text } }, hearts: both, judged: both });
    }
    for (let i = 0; i < plan.notes; i++) {
      const entry = () => ({ text: fill(LIMITS.noteLength), photo: { id: `photo-${String(++photo).padStart(4, '0')}-0000-4000-8000-000000000000`, width: 1600, height: 1200 }, at: AT });
      add({ type: 'share', contributors: both, entries: { a: entry(), b: entry() } });
    }
    for (let i = 0; i < plan.puzzles; i++) add({ type: 'puzzle', solvedBy: 'a' });
    for (let i = 0; i < plan.reallife; i++) add({ type: 'reallife', confirmedBy: both });
    const buildTurns: BuildTurn[] = done.map((_, i) => ({ n: i + 1, chooser: both[i % 2]!, offer: ['piece-one-name', 'piece-two-name', 'piece-three-name'], chosen: 'piece-one-name', placedAt: AT }));
    const placements: Placement[] = Array.from({ length: plan.spots }, (_, i) => ({ pieceId: `c${plan.number}-piece-${i}-name`, spotId: `c${plan.number}-room-spot-${i}` }));
    const milestones: ReachedMilestone[] = Array.from({ length: plan.milestones }, (_, i) => ({ at: (i + 1) * 5, reachedAt: AT, decoPiece: null, seenBy: both }));
    return { number: plan.number, done, buildTurns, placements, milestones };
  });
  const now = chapters.at(-1)!;
  // Ein geheimer Gutschein je Meilenstein und Richtung, Text in Höchstlänge, dazu die festen.
  const coupons: Coupon[] = chapters.flatMap((c) =>
    c.milestones.flatMap((m) =>
      both.map((from): Coupon => ({ kind: 'secret', id: `coupon-${c.number}-${m.at}-${from}-0000-4000-8000-000000000000`, chapter: c.number, from, to: from === 'a' ? 'b' : 'a', milestone: m.at, state: 'redeemed', redeemRequestedAt: AT, redeemedAt: AT, text: fill(LIMITS.couponTextLength) })),
    ),
  );
  return {
    id: 'house-0000-4000-8000-000000000000',
    createdAt: AT,
    players: { a: { name: fill(LIMITS.nameLength), joinedAt: AT }, b: { name: fill(LIMITS.nameLength), joinedAt: AT } },
    chapter: now.number,
    chapterStartedAt: AT,
    task: null,
    done: now.done,
    buildTurns: now.buildTurns,
    placements: now.placements,
    milestones: now.milestones,
    past: chapters.slice(0, -1).map((earlier) => ({ ...earlier, startedAt: AT, endedAt: AT })),
    coupons,
  };
}
