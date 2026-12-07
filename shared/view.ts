// Die eine Stelle, an der aus dem Stand des Servers die Sicht eines Spielers wird.
// Alles, was für `you` noch verborgen ist, bleibt hier zurück: die Kennst-du-mich-Antwort des anderen
// vor beidseitiger Abgabe und der Text eines Gutscheins, der für `you` noch verhüllt ist.
// Die Sicht wird Feld für Feld aufgebaut – ein neues Feld im Stand gelangt nie von selbst hinein.
import type { RulesContent } from './content-schema.ts';
import {
  type ActiveTask,
  type ActiveTaskView,
  type Coupon,
  type CouponView,
  type DayKey,
  type DoneTask,
  type HouseState,
  type HouseView,
  type IsoTime,
  type KnowMeAnswer,
  type KnowMeSubmission,
  otherSlot,
  type PastChapter,
  type PastChapterView,
  type Placement,
  type ReachedMilestone,
  type ShareEntry,
  type Slot,
  type TaskProgress,
  type TaskProgressView,
} from './model.ts';
import { chapterOf, chapterOpensOn, upcomingTask } from './rules.ts';
import { allIn, photoRef } from './share.ts';
import { dayKey, nextDay } from './time.ts';

export interface ViewContext {
  content: RulesContent;
  /** Serverzeit. */
  now: IsoTime;
  /** Kopplungscode des Hauses; in die Sicht kommt er nur für a und nur, solange b fehlt. */
  pairingCode: string;
}

/** Ein Beitrag Feld für Feld: nie mehr als Text, Verweis aufs Foto und Zeit. */
function entryView(entry: ShareEntry): ShareEntry {
  return { text: entry.text, photo: entry.photo ? photoRef(entry.photo) : null, at: entry.at };
}

/** Feld für Feld kopiert: In die Sicht kommt nur, was zur Antwortart gehört. */
function answerView(answer: KnowMeAnswer): KnowMeAnswer {
  switch (answer.kind) {
    case 'choice':
      return { kind: 'choice', option: answer.option };
    case 'text':
      return { kind: 'text', text: answer.text };
    case 'who':
      return { kind: 'who', who: answer.who };
    case 'scale':
      return { kind: 'scale', value: answer.value };
    case 'rank':
      return { kind: 'rank', order: [...answer.order] };
  }
}

function submissionView(submission: KnowMeSubmission | undefined): KnowMeSubmission | null {
  return submission ? { own: answerView(submission.own), guess: answerView(submission.guess) } : null;
}

/** Erledigte Aufgabe: von beiden abgeschlossen und damit für beide aufgedeckt – trotzdem Feld für Feld. */
function doneProgressView(progress: TaskProgress): TaskProgress {
  switch (progress.type) {
    case 'puzzle':
      return { type: 'puzzle', solvedBy: progress.solvedBy };
    case 'reallife':
      return { type: 'reallife', confirmedBy: [...progress.confirmedBy] };
    case 'share': {
      const entries: Partial<Record<Slot, ShareEntry>> = {};
      for (const slot of ['a', 'b'] as const) {
        const entry = progress.entries[slot];
        if (entry) entries[slot] = entryView(entry);
      }
      return { type: 'share', contributors: [...progress.contributors], entries };
    }
    case 'knowme': {
      const submissions: Partial<Record<Slot, KnowMeSubmission>> = {};
      for (const slot of ['a', 'b'] as const) {
        const submission = submissionView(progress.submissions[slot]);
        if (submission) submissions[slot] = submission;
      }
      return { type: 'knowme', submissions, hearts: [...progress.hearts], judged: [...progress.judged] };
    }
  }
}

function progressView(progress: TaskProgress, you: Slot): TaskProgressView {
  switch (progress.type) {
    case 'puzzle':
      return { type: 'puzzle', solvedBy: progress.solvedBy };
    case 'reallife':
      return { type: 'reallife', confirmedBy: [...progress.confirmedBy] };
    case 'share': {
      // Der Beitrag des anderen erst, wenn alle Beitragenden abgegeben haben – bei einem Beitragenden also,
      // sobald er abgeschickt hat. Vorher nur die Tatsache, dass er abgegeben hat.
      const mine = progress.entries[you];
      const theirs = progress.entries[otherSlot(you)];
      return {
        type: 'share',
        contributors: [...progress.contributors],
        mine: mine ? entryView(mine) : null,
        theirsSubmitted: theirs !== undefined,
        theirs: theirs && allIn(progress) ? entryView(theirs) : null,
      };
    }
    case 'knowme': {
      const mine = submissionView(progress.submissions[you]);
      const theirs = submissionView(progress.submissions[otherSlot(you)]);
      // Aufgedeckt wird erst, wenn beide abgegeben haben – vorher bleibt nur die Tatsache der Abgabe.
      const revealed = mine !== null && theirs !== null;
      return {
        type: 'knowme',
        mine,
        theirsSubmitted: theirs !== null,
        theirs: revealed ? theirs : null,
        hearts: revealed ? [...progress.hearts] : [],
        judged: revealed ? [...progress.judged] : [],
      };
    }
  }
}

function taskView(task: ActiveTask, you: Slot): ActiveTaskView {
  return {
    taskId: task.taskId,
    availableOn: task.availableOn,
    completedAt: task.completedAt,
    progress: progressView(task.progress, you),
  };
}

function couponView(coupon: Coupon, you: Slot, fixedTexts: Map<string, string>): CouponView {
  // Wer schenkt, kennt den Text; wer beschenkt wird, erst nach dem Freischalten.
  const visible = coupon.state !== 'veiled' || coupon.from === you;
  const text = coupon.kind === 'secret' ? coupon.text : (fixedTexts.get(coupon.id) ?? null);
  return {
    kind: coupon.kind,
    id: coupon.id,
    chapter: coupon.chapter,
    from: coupon.from,
    to: coupon.to,
    milestone: coupon.milestone,
    state: coupon.state,
    redeemRequestedAt: coupon.redeemRequestedAt,
    redeemedAt: coupon.redeemedAt,
    text: visible ? text : null,
  };
}

function doneView(done: DoneTask): DoneTask {
  return { taskId: done.taskId, completedAt: done.completedAt, progress: doneProgressView(done.progress) };
}

function placementsView(placements: Placement[]): Placement[] {
  return placements.map((p) => ({ pieceId: p.pieceId, spotId: p.spotId }));
}

function milestonesView(milestones: ReachedMilestone[]): ReachedMilestone[] {
  return milestones.map((m) => ({ at: m.at, reachedAt: m.reachedAt, decoPiece: m.decoPiece, seenBy: [...m.seenBy] }));
}

/** Ein abgeschlossenes Kapitel, ohne Bauzüge: Für die Erinnerung zählt, was steht. */
function pastView(past: PastChapter): PastChapterView {
  return {
    number: past.number,
    startedAt: past.startedAt,
    endedAt: past.endedAt,
    done: past.done.map(doneView),
    placements: placementsView(past.placements),
    milestones: milestonesView(past.milestones),
  };
}

/** Wann die nächste Aufgabe frühestens erscheint, wenn die aktuelle erledigt ist – sonst null. */
function nextTaskOn(state: HouseState, ctx: ViewContext): DayKey | null {
  if (!state.task?.completedAt) return null;
  // Im Kapitel geht es am Tag nach dem Erscheinen der erledigten Aufgabe weiter.
  if (upcomingTask(state, chapterOf(state, ctx.content))) return nextDay(state.task.availableOn);
  // Am Kapitelende nur, wenn die Inhalte ein nächstes Kapitel haben und alles getan ist – sonst bleibt es still.
  return chapterOpensOn(state, ctx.content);
}

export function deriveView(state: HouseState, you: Slot, ctx: ViewContext): HouseView {
  // Feste Gutscheine früherer Kapitel behalten ihren Text: nachgeschlagen wird über alle Kapitel.
  const fixedTexts = new Map(ctx.content.chapters.flatMap((c) => c.coupons.map((coupon) => [coupon.id, coupon.text] as const)));
  return {
    houseId: state.id,
    you,
    players: {
      a: { name: state.players.a.name, joinedAt: state.players.a.joinedAt },
      b: state.players.b ? { name: state.players.b.name, joinedAt: state.players.b.joinedAt } : null,
    },
    pairingCode: you === 'a' && !state.players.b ? ctx.pairingCode : null,
    today: dayKey(ctx.now),
    chapter: state.chapter,
    task: state.task ? taskView(state.task, you) : null,
    nextTaskOn: nextTaskOn(state, ctx),
    done: state.done.map(doneView),
    buildTurns: state.buildTurns.map((t) => ({ n: t.n, chooser: t.chooser, offer: [...t.offer], chosen: t.chosen, placedAt: t.placedAt })),
    placements: placementsView(state.placements),
    milestones: milestonesView(state.milestones),
    coupons: state.coupons.map((c) => couponView(c, you, fixedTexts)),
    past: state.past.map(pastView),
  };
}
