// Was die Oberfläche aus der Sicht über die Tagesaufgabe ableitet: die laufende Aufgabe samt Inhalt, was davon
// auf diesen Spieler wartet und welche beantworteten Fragen aufgedeckt zu zeigen sind. Reine Funktionen ohne
// Svelte. Wartende eigene Aktionen (`queued`) dienen nur dazu, schon Abgeschicktes nicht noch einmal anzubieten.
import type { Action } from '../../shared/actions.ts';
import type { Chapter, Content, Task } from '../../shared/content-schema.ts';
import { type ActiveTaskView, type DoneTask, type HouseView, type KnowMeAnswer, otherSlot, type PhotoRef, type Slot } from '../../shared/model.ts';
import { receiversOf } from '../../shared/rules.ts';
import { isFree, samePlaces } from '../../shared/knowme.ts';
import { answerText, type Names, namesOf } from './house.ts';

/** Ein Satzanfang ("… It is called …"): Die Auslassungspunkte am Ende bleiben beim letzten Wort, statt allein in einer Zeile zu stehen. */
export function holdDots(question: string): string {
  return question.replace(/ …$/, '\u00A0…');
}

export interface Today {
  task: ActiveTaskView;
  spec: Task;
  /** Von beiden erledigt; sie steht noch da, bis die nächste erscheint. */
  done: boolean;
}

/** Die Tagesaufgabe mit ihrem Inhalt. null: Es gibt (noch) keine, oder diese Version der App kennt sie nicht. */
export function today(view: HouseView, chapter: Chapter): Today | null {
  const task = view.task;
  const spec = task ? chapter.tasks.find((t) => t.id === task.taskId) : undefined;
  return task && spec ? { task, spec, done: task.completedAt !== null } : null;
}

type TaskAction = Extract<Action, { taskId: string }>;

/** Liegt eine eigene Aktion dieser Art zu dieser Aufgabe noch in der Warteschlange? */
export function taskSent(queued: Action[], type: TaskAction['type'], taskId: string): boolean {
  return queued.some((a) => a.type === type && a.taskId === taskId);
}

/** Bestätigt dieser Spieler bei einer Aufgabe im echten Leben den Erhalt? */
export function confirms(spec: Extract<Task, { type: 'reallife' }>, you: Slot): boolean {
  return receiversOf(spec).includes(you);
}

/** Kann dieser Spieler an der laufenden Aufgabe in der App gerade etwas tun? */
export function myStepOpen(now: Today | null, you: Slot, queued: Action[]): boolean {
  if (!now || now.done) return false;
  const { task, spec } = now;
  const progress = task.progress;
  switch (progress.type) {
    // Ein Rätsel lösen beide im Gespräch: Solange es offen ist, wartet es auf beide.
    case 'puzzle':
      return !taskSent(queued, 'puzzle.solve', task.taskId);
    case 'knowme':
      return progress.mine === null && !taskSent(queued, 'knowme.submit', task.taskId);
    case 'reallife':
      return spec.type === 'reallife' && confirms(spec, you) && !progress.confirmedBy.includes(you) && !taskSent(queued, 'reallife.confirm', task.taskId);
    // Notiz oder Foto: nur wer beiträgt, und nur bis er abgeschickt hat.
    case 'share':
      return progress.contributors.includes(you) && progress.mine === null && !taskSent(queued, 'share.submit', task.taskId);
  }
}

// ---------------------------------------------------------------- Aufgedeckte Fragen

/** Eine von beiden beantwortete Kennst-du-mich-Frage aus Sicht dieses Spielers. */
export interface Reveal {
  taskId: string;
  /** Nummer der erledigten Aufgabe (ab 1). */
  n: number;
  question: string;
  /** Meine Antwort und was der andere dafür getippt hat. */
  mine: { answer: string; theirGuess: string };
  /** Die Antwort des anderen und was ich dafür getippt habe. */
  theirs: { answer: string; myGuess: string };
  /** Mein Tipp war ein Treffer. */
  myHeart: boolean;
  /** Der Tipp des anderen war ein Treffer. */
  theirHeart: boolean;
  /**
   * Nur bei frei getippten Antworten gibt es etwas zu entscheiden: `open` – ich muss noch sagen, ob der Tipp des
   * anderen zählt; `sent` – meine Entscheidung ist unterwegs; `done` – entschieden. `none` – Auswahlfrage.
   */
  myVerdict: 'none' | 'open' | 'sent' | 'done';
  /** Bei frei getippten Antworten: Der andere hat über meinen Tipp schon entschieden. */
  theirVerdict: boolean;
  /**
   * Nur bei Ranglisten: wie viele Plätze übereinstimmen – `mine`: meine Rangliste und der Tipp des anderen,
   * `theirs`: seine Rangliste und mein Tipp.
   */
  places: { mine: number; theirs: number; of: number } | null;
}

/**
 * Was "Today" aufgedeckt zeigt: die zuletzt erledigte Aufgabe, wenn sie eine Frage war – sie bleibt stehen,
 * bis die nächste Aufgabe erledigt ist, damit beide das Ergebnis sehen, auch wer erst am nächsten Tag
 * wiederkommt – und jede ältere Frage, bei der meine Entscheidung noch aussteht.
 *
 * Das gilt über Kapitelgrenzen hinweg: Am Anfang eines neuen Kapitels ist `view.done` leer, die zuletzt erledigte
 * Aufgabe ist dann die letzte des jüngsten abgeschlossenen Kapitels. Auch dort offene Entscheidungen (der Server
 * nimmt `knowme.judge` für frühere Kapitel an) bleiben stehen. Die Aufgaben schlägt `content` über alle Kapitel nach;
 * ohne Angabe kennt die Funktion nur `chapter`.
 */
export function reveals(view: HouseView, chapter: Chapter, queued: Action[], content: Pick<Content, 'chapters'> = { chapters: [chapter] }): Reveal[] {
  const you = view.you;
  const other = otherSlot(you);
  const result: Reveal[] = [];
  const specs = new Map(content.chapters.flatMap((c) => c.tasks.map((t) => [t.id, t] as const)));
  // Alle erledigten Aufgaben in der Reihenfolge, in der sie erledigt wurden; `n` zählt je Kapitel.
  const timeline = [...view.past, view].flatMap((record) => record.done.map((done, index) => ({ done, n: index + 1 })));
  timeline.forEach(({ done, n }, position) => {
    const progress = done.progress;
    if (progress.type !== 'knowme') return;
    const spec = specs.get(done.taskId);
    const mine = progress.submissions[you];
    const theirs = progress.submissions[other];
    if (!spec || spec.type !== 'knowme' || !mine || !theirs) return;

    const free = isFree(spec.answer);
    const sent = queued.some((a) => a.type === 'knowme.judge' && a.taskId === done.taskId);
    // Eine Sicht, die das Gerät noch von einer früheren Version gespeichert hat, kennt `judged` nicht.
    const judged: Slot[] = progress.judged ?? [];
    const myVerdict = !free ? 'none' : judged.includes(you) ? 'done' : sent ? 'sent' : 'open';
    const latest = position === timeline.length - 1;
    if (!latest && myVerdict !== 'open' && myVerdict !== 'sent') return;

    const names = namesOf(view.players);
    const order = (answer: KnowMeAnswer) => (answer.kind === 'rank' ? answer.order : null);
    const [myOrder, theirGuessOrder, theirOrder, myGuessOrder] = [mine.own, theirs.guess, theirs.own, mine.guess].map(order);
    const places =
      spec.answer.kind === 'rank' && myOrder && theirGuessOrder && theirOrder && myGuessOrder
        ? { mine: samePlaces(myOrder, theirGuessOrder), theirs: samePlaces(theirOrder, myGuessOrder), of: spec.answer.items.length }
        : null;
    result.push({
      taskId: done.taskId,
      n,
      question: spec.question,
      mine: { answer: answerText(spec, mine.own, names), theirGuess: answerText(spec, theirs.guess, names) },
      theirs: { answer: answerText(spec, theirs.own, names), myGuess: answerText(spec, mine.guess, names) },
      myHeart: progress.hearts.includes(you),
      theirHeart: progress.hearts.includes(other),
      myVerdict,
      theirVerdict: free && judged.includes(other),
      places,
    });
  });
  // Das Neueste zuerst.
  return result.reverse();
}

/** Wartet auf "Today" etwas auf diesen Spieler? */
export function todayWaits(view: HouseView, chapter: Chapter, queued: Action[], content?: Pick<Content, 'chapters'>): boolean {
  return myStepOpen(today(view, chapter), view.you, queued) || reveals(view, chapter, queued, content).some((r) => r.myVerdict === 'open');
}

// ---------------------------------------------------------------- Notiz oder Foto, erledigt

/** Ein Beitrag zu einer erledigten Notiz- oder Foto-Aufgabe, mit dem Namen dessen, der ihn geschickt hat. */
export interface SharedEntry {
  slot: Slot;
  name: string;
  text: string | null;
  photo: PhotoRef | null;
}

/** Die zuletzt erledigte Aufgabe, wenn sie eine Notiz oder ein Foto war – mit allen Beiträgen. */
export interface Shared {
  taskId: string;
  kind: 'photo' | 'note';
  title: string;
  entries: SharedEntry[];
}

/**
 * Was "Today" unter der Aufgabe zeigt: die zuletzt erledigte Aufgabe, wenn sie eine Notiz oder ein Foto war. Wie
 * aufgedeckte Fragen bleibt sie stehen, bis die nächste Aufgabe erledigt ist – auch über eine Kapitelgrenze. Die
 * Aufgaben schlägt `content` über alle Kapitel nach; was diese Version der App nicht kennt, zeigt sie nicht.
 */
export function lastShared(view: HouseView, content: Pick<Content, 'chapters'>): Shared | null {
  const latest = [...view.past, view].flatMap((record) => record.done).at(-1);
  if (!latest) return null;
  const spec = content.chapters.flatMap((c) => c.tasks).find((t) => t.id === latest.taskId);
  return sharedOf(latest, spec, namesOf(view.players), view.you);
}

/** Eine erledigte Notiz- oder Foto-Aufgabe mit allen Beiträgen, der eigene zuerst; null für jede andere Aufgabe. */
export function sharedOf(done: DoneTask, spec: Task | undefined, names: Names, you: Slot): Shared | null {
  const progress = done.progress;
  if (progress.type !== 'share' || !spec || spec.type !== 'share') return null;
  const order: Slot[] = [you, otherSlot(you)];
  const entries = order.flatMap((slot) => {
    const entry = progress.entries[slot];
    return entry ? [{ slot, name: names[slot], text: entry.text, photo: entry.photo }] : [];
  });
  return { taskId: done.taskId, kind: spec.kind, title: spec.title, entries };
}
