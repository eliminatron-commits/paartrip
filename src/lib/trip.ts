// Die Reise (seit Phase 10): Halte, Ankunft, Route und Reisetagebuch – abgeleitet aus der Sicht und den Inhalten.
// Reine Funktionen ohne Svelte, damit Vitest sie prüfen kann. Nichts hiervon steht im Stand: Ein Halt ist die Strecke
// zwischen zwei Meilensteinen, das Tagebuch liest nur erledigte Aufgaben (deriveView hat sie schon für beide aufgedeckt),
// und ob eine Postkarte schon geöffnet wurde, merkt sich nur das Gerät.
import { type Chapter, type Content, type Fork, isTrip, legSpans, type Settled, type Stop, type StoryScene, type Task, type TripChapter } from '../../shared/content-schema.ts';
import { type ActiveTaskView, type DoneTask, type HouseView, type IsoTime, otherSlot, type ReachedMilestone, type Slot } from '../../shared/model.ts';
import { positionOf } from '../../shared/rules.ts';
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
  const spans = legSpans(chapter.milestones);
  return chapter.route.stops.flatMap((stop, index) => {
    const span = spans[index];
    return span ? [{ index, stop, ...span }] : [];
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
export const position = (record: TripRecord): number => positionOf(record);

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
 * Ist das Paar noch auf dem Weg zu seinem Halt? Auf einer Seereise gehören die ersten Aufgaben eines Halts der Überfahrt
 * (`crossing`): Der Halt zählt schon, aber seine Landschaft und seine Postkarte kommen erst mit dem Land in Sicht.
 */
export function atSea(record: TripRecord, chapter: TripChapter): boolean {
  const { crossing } = chapter.route;
  const leg = currentLeg(record, chapter);
  return crossing !== undefined && leg !== null && !record.ended && position(record) < leg.first + crossing.tasks;
}

/**
 * Wie ein Halt auf der Karte steht: schon besucht, gerade hier, als nächster angekündigt (mit Namen) oder noch
 * unbekannt (nur ein Punkt – die Halte sollen eine Überraschung bleiben, Wunsch des Nutzers). Auf See ist das Paar an
 * keinem: Der letzte Halt ist besucht, der nächste angekündigt.
 */
export type StopState = 'visited' | 'here' | 'next' | 'ahead';

export function stopStates(record: TripRecord, chapter: TripChapter): StopState[] {
  const sea = atSea(record, chapter);
  const reached = arrivedCount(record, chapter) - (sea ? 1 : 0);
  return legsOf(chapter).map((leg): StopState => {
    if (record.ended || leg.index < reached - (sea ? 0 : 1)) return 'visited';
    if (leg.index < reached) return 'here';
    return leg.index === reached ? 'next' : 'ahead';
  });
}

/**
 * Wo das Boot auf der Seekarte ist: auf dem Weg zu Halt `to`, `t` = 1 heißt angekommen. Vor dem ersten Halt kommt es aus dem
 * Starthafen. Im Hafen liegt es, auch wenn dort Tage vergehen – es rückt weiter, wenn das Paar wirklich fährt.
 */
export function shipAt(record: TripRecord, chapter: TripChapter): { to: number; t: number } {
  const leg = currentLeg(record, chapter);
  if (!leg) return { to: 0, t: 0 };
  if (!atSea(record, chapter)) return { to: leg.index, t: 1 };
  return { to: leg.index, t: (position(record) - leg.first + 1) / ((chapter.route.crossing?.tasks ?? 0) + 1) };
}

// ---------------------------------------------------------------- Kurswahl

/**
 * Wer den Kurs bestimmt hat, aus der erledigten Frage: Gleiche Wahl gilt. Bei verschiedener steuert, wer den anderen richtig
 * getippt hat; haben beide oder keiner richtig getippt, der Kapitän dieser Wahl. `option`: die gewählte Antwort. null, solange
 * die Frage nicht erledigt ist. Beide Geräte lesen dieselben Antworten und kommen so zum selben Ergebnis.
 */
export function settle(done: readonly DoneTask[], fork: Pick<Fork, 'question' | 'captain'>): (Pick<Settled, 'by' | 'helm'> & { option: number }) | null {
  const progress = done.find((d) => d.taskId === fork.question)?.progress;
  if (progress?.type !== 'knowme') return null;
  const pick = (slot: Slot, what: 'own' | 'guess') => {
    const answer = progress.submissions[slot]?.[what];
    return answer?.kind === 'choice' ? answer.option : null;
  };
  const own = { a: pick('a', 'own'), b: pick('b', 'own') };
  if (own.a === null || own.b === null) return null;
  if (own.a === own.b) return { option: own.a, by: 'both', helm: null };
  const right = { a: pick('a', 'guess') === own.b, b: pick('b', 'guess') === own.a };
  const helm: Slot = right.a === right.b ? fork.captain : right.a ? 'a' : 'b';
  return { option: own[helm]!, by: right.a === right.b ? 'captain' : 'guess', helm };
}

// Dieselbe Wahl ergibt dasselbe Objekt: Sonst sähe jeder Abgleich für die Oberfläche wie ein neues Kapitel aus.
const settledRoutes = new WeakMap<Chapter, Map<string, Chapter>>();

/**
 * Das Kapitel mit dem Kurs, den dieses Paar gewählt hat: In `route.stops` steht die gewählte Insel, ihre Texte (`instead`)
 * gelten, `route.forks` enthält nur noch offene Wahlen und `route.settled` die gefallenen. Ohne Kurswahl kommt dasselbe Objekt zurück.
 */
export function routeFor(record: TripRecord, chapter: Chapter): Chapter {
  if (!isTrip(chapter) || !chapter.route.forks) return chapter;
  const { forks, stops } = chapter.route;
  const spans = legSpans(chapter.milestones);
  const choices = forks.map((fork) => {
    const choice = settle(record.done, fork);
    // Sind sie schon dort, ohne dass sich eine Wahl lesen lässt, gilt die erste Insel: Eine Reise bleibt nie stehen.
    const there = record.ended || position(record) >= (spans[fork.at]?.first ?? Infinity);
    return choice ?? (there ? { option: 0, by: 'captain' as const, helm: fork.captain } : null);
  });
  if (choices.every((choice) => choice === null)) return chapter;

  const known = settledRoutes.get(chapter) ?? new Map<string, Chapter>();
  settledRoutes.set(chapter, known);
  const key = JSON.stringify(choices);
  const before = known.get(key);
  if (before) return before;

  const route: TripChapter['route'] = { ...chapter.route, stops: [...stops], settled: [] };
  const open: Fork[] = [];
  let { tasks, story } = chapter;
  forks.forEach((fork, i) => {
    const choice = choices[i];
    if (!choice) {
      open.push(fork);
      return;
    }
    const first = stops[fork.at]!;
    const [chosen, missed] = choice.option === 1 ? [fork.other, first] : [first, fork.other];
    route.stops[fork.at] = chosen;
    route.settled!.push({ at: fork.at, question: fork.question, missed, by: choice.by, helm: choice.helm });
    const { scene, tasks: texts = {} } = chosen.instead ?? {};
    if (scene) story = story.map((s) => (s.milestone === chapter.milestones[fork.at] ? { ...s, ...scene } : s));
    tasks = tasks.map((task) => (texts[task.id] ? ({ ...task, ...texts[task.id] } as Task) : task));
  });
  if (open.length > 0) route.forks = open;
  else delete route.forks;
  const resolved: Chapter = { ...chapter, tasks, story, route };
  known.set(key, resolved);
  return resolved;
}

/** Die Inhalte, wie sie für dieses Paar gelten: jedes gespielte Kapitel mit seinem Kurs (`routeFor`). Ohne Kurswahl dasselbe Objekt. */
export function contentFor(view: HouseView | null, content: Content): Content {
  if (!view) return content;
  const chapters = content.chapters.map((chapter) => {
    if (chapter.number === view.chapter) return routeFor(view, chapter);
    const past = view.past.find((p) => p.number === chapter.number);
    return past ? routeFor({ ...past, ended: true }, chapter) : chapter;
  });
  return chapters.every((chapter, i) => chapter === content.chapters[i]) ? content : { ...content, chapters };
}

/** Was unter der aufgedeckten Frage steht, wenn an ihr der Kurs hing: wer entschieden hat und wohin es geht. */
export function courseLine(chapter: Chapter, taskId: string, names: Names): string | null {
  const settled = isTrip(chapter) ? chapter.route.settled?.find((s) => s.question === taskId) : undefined;
  if (!isTrip(chapter) || !settled) return null;
  const course = `Course set for ${nameInText(chapter.route.stops[settled.at]!)}.`;
  if (settled.by === 'both' || settled.helm === null) return `You both want the same. ${course}`;
  const [helm, other] = [names[settled.helm], names[otherSlot(settled.helm)]];
  if (settled.by === 'guess') return `${helm} saw ${other}'s answer coming and takes the helm. ${course}`;
  return `You could not agree, and this time ${helm} is the captain. ${course}`;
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
  const leg = atSea(view, chapter) ? null : currentLeg(view, chapter);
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

/** Wie die Oberfläche das nennt, was das Paar einrichtet: eine Reise ohne Boot ist die mit dem Campingbus. */
export function placeNoun(chapter: Pick<Chapter, 'kind' | 'boat'>): 'house' | 'bus' | 'boat' {
  if (chapter.kind === 'house') return 'house';
  return chapter.boat ? 'boat' : 'bus';
}
