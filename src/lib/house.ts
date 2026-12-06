// Was die Oberfläche aus der Sicht des Servers ableitet: der nächste Schritt im Haus, Erinnerungsstücke,
// Geschenke. Reine Funktionen ohne Svelte, damit Vitest sie prüfen kann. Nichts hiervon verändert die Sicht –
// wartende eigene Aktionen (`queued`) dienen nur dazu, schon Abgeschicktes nicht noch einmal anzubieten.
import type { Action } from '../../shared/actions.ts';
import type { Chapter, Content, Piece, StoryScene, Task } from '../../shared/content-schema.ts';
import { type BuildTurn, type CouponView, type HouseView, type KnowMeAnswer, otherSlot, type PastChapterView, type ReachedMilestone, type Slot } from '../../shared/model.ts';
import { isFree, SCALE_MAX } from '../../shared/knowme.ts';
import { activeTurn, milestoneForDeposit, unplacedDeco } from '../../shared/rules.ts';

export function chapterFor(view: Pick<HouseView, 'chapter'>, content: Content): Chapter | null {
  return content.chapters.find((c) => c.number === view.chapter) ?? null;
}

export function pieceMap(chapter: Chapter): Map<string, Piece> {
  return new Map(chapter.pieces.map((p) => [p.id, p]));
}

/** Ein abgeschlossenes Kapitel, das diese Version der App kennt: was damals erspielt wurde und sein Inhalt. */
export interface PastEntry {
  record: PastChapterView;
  chapter: Chapter;
}

/** Die abgeschlossenen Kapitel, älteste zuerst. Ein Kapitel, das das Bündel nicht kennt, fehlt (statt eines Fehlers). */
export function pastChapters(view: Pick<HouseView, 'past'>, content: Pick<Content, 'chapters'>): PastEntry[] {
  return view.past.flatMap((record) => {
    const chapter = content.chapters.find((c) => c.number === record.number);
    return chapter ? [{ record, chapter }] : [];
  });
}

// ---------------------------------------------------------------- Der nächste Schritt im Haus

/** `sent`: Die eigene Aktion dazu liegt schon in der Warteschlange. */
export type Move =
  | { kind: 'choose'; turn: BuildTurn; sent: boolean }
  | { kind: 'place'; turn: BuildTurn; pieceId: string; sent: boolean }
  | { kind: 'deco'; pieceId: string; sent: boolean }
  | { kind: 'wait-choose'; turn: BuildTurn }
  | { kind: 'wait-place'; turn: BuildTurn; pieceId: string };

/**
 * Alles, was im Haus offen ist: der Bauzug, der gerade dran ist (Bauzüge laufen einer nach dem anderen),
 * danach Dekostücke aus Geschenken.
 */
export function openMoves(view: HouseView, queued: Action[]): Move[] {
  const moves: Move[] = [];
  const turn = activeTurn(view);
  if (turn) {
    const mine = turn.chooser === view.you;
    if (turn.chosen === null) {
      if (mine) moves.push({ kind: 'choose', turn, sent: queued.some((a) => a.type === 'build.choose' && a.turn === turn.n) });
      else moves.push({ kind: 'wait-choose', turn });
    } else if (mine) {
      moves.push({ kind: 'wait-place', turn, pieceId: turn.chosen });
    } else {
      moves.push({ kind: 'place', turn, pieceId: turn.chosen, sent: queued.some((a) => a.type === 'build.place' && a.turn === turn.n) });
    }
  }
  for (const pieceId of unplacedDeco(view)) {
    moves.push({ kind: 'deco', pieceId, sent: queued.some((a) => a.type === 'piece.move' && a.pieceId === pieceId) });
  }
  return moves;
}

const isMine = (move: Move): move is Extract<Move, { sent: boolean }> => move.kind === 'choose' || move.kind === 'place' || move.kind === 'deco';

/** Der eine Schritt, den die Oberfläche zeigt: zuerst, was ich tun kann, dann schon Abgeschicktes, dann Warten. */
export function nextMove(moves: Move[]): Move | null {
  return moves.find((m) => isMine(m) && !m.sent) ?? moves.find(isMine) ?? moves[0] ?? null;
}

/** Wartet im Haus etwas auf mich? */
export function myTurn(moves: Move[]): boolean {
  return moves.some((m) => isMine(m) && !m.sent);
}

// ---------------------------------------------------------------- Meilensteine

/** Der früheste Meilenstein, dessen Szene und Geschenk dieser Spieler noch nicht gesehen hat. */
export function unseenMilestone(view: HouseView, queued: Action[]): ReachedMilestone | null {
  const sent = new Set(queued.flatMap((a) => (a.type === 'milestone.seen' ? [a.milestone] : [])));
  return [...view.milestones].sort((x, y) => x.at - y.at).find((m) => !m.seenBy.includes(view.you) && !sent.has(m.at)) ?? null;
}

export function sceneFor(chapter: Chapter, milestone: number): StoryScene | null {
  return chapter.story.find((s) => s.milestone === milestone) ?? null;
}

/** Der nächste Meilenstein, der noch aussteht. */
export function nextMilestone(view: HouseView, chapter: Chapter): number | null {
  return chapter.milestones.find((m) => m > view.done.length) ?? null;
}

// ---------------------------------------------------------------- Geschenke

export interface Gifts {
  /** Für mich, nach Meilenstein. */
  forMe: CouponView[];
  /** Von mir. */
  fromMe: CouponView[];
}

export function gifts(view: HouseView): Gifts {
  // Gutscheine gelten für das ganze Haus: die früherer Kapitel zuerst.
  const sorted = [...view.coupons].sort((x, y) => x.chapter - y.chapter || x.milestone - y.milestone);
  return { forMe: sorted.filter((c) => c.to === view.you), fromMe: sorted.filter((c) => c.from === view.you) };
}

/** Die Gutscheine dieses Kapitels, die an diesem Meilenstein offen liegen – Meilenstein 5 in Kapitel 2 ist nicht der aus Kapitel 1. */
export function unwrappedAt(view: Pick<HouseView, 'coupons'>, chapter: Pick<Chapter, 'number'>, at: number): CouponView[] {
  return view.coupons.filter((c) => c.chapter === chapter.number && c.milestone === at && c.state !== 'veiled');
}

/** Kann noch ein geheimer Gutschein hinterlegt werden? Nach dem letzten Meilenstein des Kapitels nicht mehr. */
export function canDeposit(view: HouseView, chapter: Chapter): boolean {
  return milestoneForDeposit(view, chapter) !== null;
}

/** Ein Gutschein von mir, dessen Einlösen der andere angefragt hat – ich bin mit Bestätigen dran. */
export function awaitsMyConfirm(coupon: CouponView, you: Slot): boolean {
  return coupon.from === you && coupon.state === 'unlocked' && coupon.redeemRequestedAt !== null;
}

export function redeemSent(coupon: CouponView, queued: Action[]): boolean {
  return queued.some((a) => (a.type === 'coupon.requestRedeem' || a.type === 'coupon.confirmRedeem') && a.couponId === coupon.id);
}

// ---------------------------------------------------------------- Erinnerungsstücke

/** Eine beantwortete Kennst-du-mich-Frage: bleibt als gerahmte Notiz im Haus lesbar. */
export interface Memory {
  /** Nummer der erledigten Aufgabe (ab 1). */
  n: number;
  question: string;
  answers: Record<Slot, string>;
  /** Wer die Antwort des anderen richtig getippt hat. */
  hearts: Slot[];
}

/** Die Namen beider Spieler, für Antworten auf "Wer von uns eher …?". */
export type Names = Record<Slot, string>;

export function namesOf(players: HouseView['players']): Names {
  return { a: players.a.name, b: players.b?.name ?? 'Your partner' };
}

/**
 * Eine Antwort als Text: der getippte Text, die gewählte Option, der Name (oder "Both of us"), der Wert der Skala
 * oder die Rangliste. Passt die Antwort nicht zur Frage, ist der Text leer.
 */
export function answerText(task: Extract<Task, { type: 'knowme' }>, answer: KnowMeAnswer, names: Names): string {
  const spec = task.answer;
  switch (answer.kind) {
    case 'text':
      return isFree(spec) ? answer.text : '';
    case 'choice':
      return spec.kind === 'choice' ? (spec.options[answer.option] ?? '') : '';
    case 'who':
      return spec.kind !== 'who' ? '' : answer.who === 'both' ? 'Both of us' : names[answer.who];
    case 'scale':
      return spec.kind === 'scale' ? `${answer.value} of ${SCALE_MAX}` : '';
    case 'rank':
      return spec.kind === 'rank' ? answer.order.map((i) => spec.items[i] ?? '').join(' › ') : '';
  }
}

/** Die Erinnerungsstücke eines Kapitels: des laufenden (die Sicht) oder eines abgeschlossenen (sein Eintrag in `past`). */
export function memories(record: Pick<HouseView, 'done'>, chapter: Chapter, names: Names): Memory[] {
  const result: Memory[] = [];
  record.done.forEach((done, index) => {
    if (done.progress.type !== 'knowme') return;
    const task = chapter.tasks.find((t) => t.id === done.taskId);
    const { a, b } = done.progress.submissions;
    if (!task || task.type !== 'knowme' || !a || !b) return;
    result.push({
      n: index + 1,
      question: task.question,
      answers: { a: answerText(task, a.own, names), b: answerText(task, b.own, names) },
      hearts: [...done.progress.hearts],
    });
  });
  return result;
}

export { otherSlot };
