// Die Reise (seit Phase 10): Halte, Ankunft, Route und Reisetagebuch – abgeleitet aus der Sicht und den Inhalten.
// Reine Funktionen ohne Svelte, damit Vitest sie prüfen kann. Nichts hiervon steht im Stand: Ein Halt ist die Strecke
// zwischen zwei Meilensteinen, das Tagebuch liest nur erledigte Aufgaben (deriveView hat sie schon für beide aufgedeckt),
// und ob eine Postkarte schon geöffnet wurde, merkt sich nur das Gerät.
import { type Chapter, isTrip, type Stop, type StoryScene, type TripChapter } from '../../shared/content-schema.ts';
import type { ActiveTaskView, DoneTask, HouseView, IsoTime, ReachedMilestone, Slot } from '../../shared/model.ts';
import { type Memory, memories, type Names, sceneFor } from './house.ts';
import { type Shared, sharedOf } from './tasks.ts';

/** Ein Halt mit den Nummern seiner Aufgaben (ab 1): von `first` bis `last`; `last` ist sein Meilenstein. */
export interface Leg {
  index: number;
  stop: Stop;
  first: number;
  last: number;
}

/** Halt i umfasst die Aufgaben nach Meilenstein i − 1 bis einschließlich Meilenstein i. */
export function legsOf(chapter: TripChapter): Leg[] {
  return chapter.route.stops.flatMap((stop, index) => {
    const last = chapter.milestones[index];
    return last === undefined ? [] : [{ index, stop, first: (chapter.milestones[index - 1] ?? 0) + 1, last }];
  });
}

/**
 * Was ein Kapitel erspielt hat: das laufende (die Sicht, mit `task`) oder ein abgeschlossenes (aus `past`, `ended`).
 * Ein abgeschlossenes ist ganz gefahren.
 */
export interface TripRecord {
  done: DoneTask[];
  milestones: ReachedMilestone[];
  task?: ActiveTaskView | null;
  ended?: boolean;
}

/**
 * Nummer der Aufgabe (ab 1), bei der das Paar steht: Eine offene zählt mit, eine erledigte, die bis zum nächsten Tag
 * stehen bleibt, nicht – angekommen ist man an einem Halt erst, wenn seine erste Aufgabe erscheint.
 */
export function position(record: TripRecord): number {
  return record.done.length + (record.task && record.task.completedAt === null ? 1 : 0);
}

/** Wie viele Halte erreicht sind (0 … alle). */
export function arrivedCount(record: TripRecord, chapter: TripChapter): number {
  const legs = legsOf(chapter);
  if (record.ended) return legs.length;
  const at = position(record);
  return legs.filter((leg) => leg.first <= at).length;
}

/** Der Halt, an dem das Paar gerade ist (bei einer abgeschlossenen Reise der letzte); null vor der ersten Aufgabe. */
export function currentLeg(record: TripRecord, chapter: TripChapter): Leg | null {
  return legsOf(chapter)[arrivedCount(record, chapter) - 1] ?? null;
}

/**
 * Wie ein Halt auf der Karte steht: schon besucht, gerade hier, als nächster angekündigt (mit Namen) oder noch
 * unbekannt (nur ein Punkt – die Halte sollen eine Überraschung bleiben, Wunsch des Nutzers).
 */
export type StopState = 'visited' | 'here' | 'next' | 'ahead';

export function stopStates(record: TripRecord, chapter: TripChapter): StopState[] {
  const arrived = arrivedCount(record, chapter);
  return legsOf(chapter).map((leg): StopState => {
    if (record.ended || leg.index < arrived - 1) return 'visited';
    if (leg.index === arrived - 1) return 'here';
    return leg.index === arrived ? 'next' : 'ahead';
  });
}

/** Wo das Schiff auf einem Meeresband liegt: bei `from`, bis ein Halt auf einer Karte darunter erreicht ist. */
export function ferrySide(record: TripRecord, chapter: TripChapter, mapId: string): 'from' | 'to' {
  const mapIndex = chapter.route.maps.findIndex((m) => m.id === mapId);
  const here = currentLeg(record, chapter);
  const hereIndex = here ? chapter.route.maps.findIndex((m) => m.id === here.stop.map) : -1;
  return hereIndex > mapIndex ? 'to' : 'from';
}

// ---------------------------------------------------------------- Reisetagebuch

/** Ein Eintrag im Tagebuch, in der Reihenfolge, in der die Aufgaben erledigt wurden. */
export type JournalItem = { kind: 'shared'; n: number; shared: Shared } | { kind: 'question'; n: number; memory: Memory };

export interface JournalPage {
  leg: Leg;
  /** Fotos, Notizen und aufgedeckte Fragen dieses Halts – keine Aufgaben im echten Leben, keine Rätsel, keine Geschenke. */
  items: JournalItem[];
  /** Die Szene am Ende des Halts, sobald sein Meilenstein erreicht ist. */
  scene: StoryScene | null;
  /** Wann die erste und die letzte erledigte Aufgabe des Halts erledigt wurde (Serverzeit); null, solange keine. */
  days: { from: IsoTime; to: IsoTime } | null;
}

/**
 * Die Seite eines Halts. Gelesen wird nur `done`: Was dort steht, ist für beide erledigt und damit aufgedeckt – die
 * laufende Aufgabe kommt nie ins Tagebuch, auch nicht mit der eigenen Abgabe.
 */
export function journalPage(record: Pick<TripRecord, 'done' | 'milestones'>, chapter: TripChapter, leg: Leg, names: Names, you: Slot): JournalPage {
  const inLeg = (n: number) => n >= leg.first && n <= leg.last;
  const items: JournalItem[] = [];
  const questions = new Map(memories(record, chapter, names).map((memory) => [memory.n, memory]));
  record.done.forEach((done, index) => {
    const n = index + 1;
    if (!inLeg(n)) return;
    const memory = questions.get(n);
    if (memory) {
      items.push({ kind: 'question', n, memory });
      return;
    }
    const shared = sharedOf(done, chapter.tasks.find((t) => t.id === done.taskId), names, you);
    if (shared) items.push({ kind: 'shared', n, shared });
  });
  const ours = record.done.slice(leg.first - 1, leg.last);
  const first = ours[0];
  const last = ours.at(-1);
  return {
    leg,
    items,
    scene: record.milestones.some((m) => m.at === leg.last) ? sceneFor(chapter, leg.last) : null,
    days: first && last ? { from: first.completedAt, to: last.completedAt } : null,
  };
}

// ---------------------------------------------------------------- Postkarten

/** Merker für eine geöffnete Postkarte: je Haus, Kapitel und Halt – ein neues Haus auf demselben Gerät beginnt leer. */
export function postcardKey(view: Pick<HouseView, 'houseId'>, chapter: Pick<Chapter, 'number'>, stop: Pick<Stop, 'id'>): string {
  return `${view.houseId}:${chapter.number}:${stop.id}`;
}

/**
 * Die Postkarte, auf die Home hinweist: nur die des aktuellen Halts der laufenden Reise, und nur, solange dieses
 * Gerät sie nicht geöffnet hat. Ältere liegen ohnehin im Tagebuch – so kommt nach einer Neuinstallation höchstens
 * eine Postkarte noch einmal.
 */
export function arrival(view: HouseView, chapter: Chapter, seen: readonly string[]): Leg | null {
  if (!isTrip(chapter) || chapter.number !== view.chapter) return null;
  const leg = currentLeg(view, chapter);
  return leg && !seen.includes(postcardKey(view, chapter, leg.stop)) ? leg : null;
}

/** Der Halt, der an diesem Meilenstein endet (für die Szene, siehe `partingLine`); null bei einem Haus. */
export function legEndingAt(chapter: Chapter, milestone: number): Leg | null {
  return isTrip(chapter) ? (legsOf(chapter).find((leg) => leg.last === milestone) ?? null) : null;
}

// ---------------------------------------------------------------- Wörter

/** Der Name eines Halts mitten im Satz ("from the Alps"); auf der Karte und als Überschrift steht `name`. */
export function nameInText(stop: Pick<Stop, 'name' | 'nameInText'>): string {
  return stop.nameInText ?? stop.name;
}

/** Die Zeile über der Szene am Ende eines Halts: ein Abschied – nur am letzten nicht, dort ist das Paar am Ziel. */
export function partingLine(chapter: TripChapter, leg: Leg): string {
  return leg.index === legsOf(chapter).length - 1 ? `Journey's end: ${leg.stop.name}` : `Farewell, ${leg.stop.name}`;
}

/** Wie die Oberfläche das nennt, was das Paar einrichtet. */
export function placeNoun(chapter: Pick<Chapter, 'kind'>): 'house' | 'bus' {
  return chapter.kind === 'trip' ? 'bus' : 'house';
}
