// Bringt einen gespeicherten Stand auf die heutige Form. Der Worker ruft das bei jedem Laden auf: Was eine
// frühere Version geschrieben hat, darf keinen Abgleich scheitern lassen. Gespeichert wird die neue Form mit
// der nächsten Änderung am Haus. Reine Funktion ohne Datenbank; ein zweiter Aufruf ändert nichts.
import type { ActiveTask, Coupon, DoneTask, HouseState, IsoTime, PastChapter, Slot, TaskProgress } from './model.ts';

/** Fortschritt, wie ihn auch ältere Versionen geschrieben haben: Bis Phase 3 fehlte bei Fragen `judged`. */
type StoredProgress = Exclude<TaskProgress, { type: 'knowme' }> | (Omit<Extract<TaskProgress, { type: 'knowme' }>, 'judged'> & { judged?: Slot[] });

type StoredDone = Omit<DoneTask, 'progress'> & { progress: StoredProgress };

/** Bis Phase 6 hatten Gutscheine kein Kapitel – es gab nur eines. */
type StoredCoupon = Coupon extends infer C ? (C extends Coupon ? Omit<C, 'chapter'> & { chapter?: number } : never) : never;

export type StoredHouseState = Omit<HouseState, 'task' | 'done' | 'past' | 'coupons' | 'chapterStartedAt'> & {
  task: (Omit<ActiveTask, 'progress'> & { progress: StoredProgress }) | null;
  done: StoredDone[];
  /** Fehlt in Ständen von vor Phase 7. */
  past?: (Omit<PastChapter, 'done'> & { done: StoredDone[] })[];
  /** Fehlt in Ständen von vor Phase 7. */
  chapterStartedAt?: IsoTime;
  coupons: StoredCoupon[];
};

function currentProgress(progress: StoredProgress): TaskProgress {
  return progress.type === 'knowme' ? { ...progress, judged: progress.judged ?? [] } : progress;
}

/** Eine Stelle für alles, was je Kapitel gespeichert ist – gilt für das laufende und für jedes in `past`. */
function upgradeDone(done: StoredDone[]): DoneTask[] {
  return done.map((d) => ({ ...d, progress: currentProgress(d.progress) }));
}

export function upgradeState(stored: StoredHouseState): HouseState {
  return {
    ...stored,
    task: stored.task ? { ...stored.task, progress: currentProgress(stored.task.progress) } : null,
    done: upgradeDone(stored.done),
    // Vor Phase 7 begann das eine Kapitel mit dem Einzug von b – da erschien die erste Aufgabe.
    chapterStartedAt: stored.chapterStartedAt ?? stored.players.b?.joinedAt ?? stored.createdAt,
    past: (stored.past ?? []).map((p) => ({ ...p, done: upgradeDone(p.done) })),
    // Vor Phase 7 gehörte jeder Gutschein zu dem einen Kapitel, das das Haus je hatte.
    coupons: stored.coupons.map((c) => ({ ...c, chapter: c.chapter ?? stored.chapter }) as Coupon),
  };
}
