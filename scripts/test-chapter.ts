// NUR FÜR TESTS: ein zweites Kapitel, abgeleitet aus Kapitel 1, damit sich der Kapitelwechsel durchspielen
// lässt, bevor es echte Inhalte für Kapitel 2 gibt. Es entsteht nur mit `--with-test-chapter` und nur nach
// generated-next/ (npm run content:next) – nie nach generated/, aus dem App und Worker veröffentlicht werden.
// scripts/production-content.test.ts wacht darüber, dass nichts aus src/, shared/ oder worker/src/ es importiert.
//
// Absichtlich dieselben Meilenstein-Nummern wie in Kapitel 1 (5 und 10): So fällt auf, wo ein Kapitelfilter fehlt.
// Vorne stehen je eine Frage jeder Antwortart, die Kapitel 1 nicht hat (Phase 8), dann eine Foto-Aufgabe für beide
// und eine Notiz für einen (Phase 9), danach Aufgaben aus Kapitel 1.
import type { Chapter, Content, KnowMeTask, ShareTask, SvgArt } from '../shared/content-schema.ts';

export const TEST_PREFIX = 't2-';
const TASKS = 10;

const renamed = (id: string) => `${TEST_PREFIX}${id}`;

/** Je eine Frage der Antwortarten seit Phase 8; "Dies oder das" ist eine Auswahl mit genau zwei Antworten. */
export const FORMAT_QUESTIONS: KnowMeTask[] = [
  { id: renamed('knowme-either'), type: 'knowme', question: 'Mountains or the sea?', answer: { kind: 'choice', options: ['Mountains', 'The sea'] } },
  { id: renamed('knowme-who'), type: 'knowme', question: 'Who of us is more likely to sleep through the alarm?', answer: { kind: 'who' } },
  { id: renamed('knowme-scale'), type: 'knowme', question: 'How much do you look forward to Monday?', answer: { kind: 'scale', low: 'Not at all', high: 'Very much' } },
  { id: renamed('knowme-rank'), type: 'knowme', question: 'Rank these trips, favourite first.', answer: { kind: 'rank', items: ['Beach', 'City', 'Mountains', 'Road trip'] } },
  { id: renamed('knowme-sentence'), type: 'knowme', question: 'The perfect Sunday starts with …', answer: { kind: 'sentence', maxLength: 80 } },
];

/** Notiz und Foto (Phase 9): ein Foto von beiden, eine Notiz nur von a. */
export const SHARE_TASKS: ShareTask[] = [
  { id: renamed('photo-sky'), type: 'share', kind: 'photo', doer: 'both', title: 'The sky right now', prompt: 'Take a photo of the sky above you, wherever you are.' },
  { id: renamed('note-wish'), type: 'share', kind: 'note', doer: 'a', title: 'A small wish', prompt: 'Write down one small thing you would love to do together this month.' },
];

/** Zeichnungs-ids der Datei `fileId` bekommen das Präfix – auch jeder Verweis darauf (url(#…), href="#…"). */
function renameArt(art: SvgArt, fileId: string): SvgArt {
  const escaped = fileId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { ...art, body: art.body.replace(new RegExp(`(id="|#)${escaped}-`, 'g'), `$1${TEST_PREFIX}${fileId}-`) };
}

export function withTestChapter(content: Content): Content {
  const first = content.chapters[0];
  if (!first) throw new Error('Kapitel 1 fehlt');
  const number = content.chapters.length + 1;

  const own = [...FORMAT_QUESTIONS, ...SHARE_TASKS];
  const tasks = [...own, ...first.tasks.slice(0, TASKS - own.length).map((task) => ({ ...task, id: renamed(task.id) }))];
  const rooms = first.rooms.map((room) => ({
    ...room,
    id: renamed(room.id),
    art: renameArt(room.art, room.id),
    ...(room.front ? { front: renameArt(room.front, room.id) } : {}),
    spots: room.spots.map((spot) => ({ ...spot, id: renamed(spot.id) })),
  }));
  // Alle gewöhnlichen Stücke; ein einziges Dekostück, für Meilenstein 5.
  const deco = first.pieces.find((piece) => piece.milestone === 5);
  if (!deco) throw new Error('Kapitel 1 hat kein Dekostück an Meilenstein 5');
  const pieces = first.pieces
    .filter((piece) => piece.milestone === undefined || piece === deco)
    .map((piece) => ({ ...piece, id: renamed(piece.id), art: renameArt(piece.art, piece.id) }));
  const story = [5, 10].map((milestone) => {
    const scene = first.story.find((s) => s.milestone === milestone);
    if (!scene) throw new Error(`Kapitel 1 hat keine Szene an Meilenstein ${milestone}`);
    return { ...scene, id: renamed(scene.id) };
  });

  const chapter: Chapter = {
    number,
    kind: 'house',
    title: 'Test Chapter',
    titleVi: first.titleVi,
    rooms,
    taskOrder: tasks.map((task) => task.id),
    milestones: [5, 10],
    build: first.build,
    tasks,
    story,
    pieces,
    // Andersherum als in Kapitel 1: b schenkt a.
    coupons: [{ id: renamed('fixed-10'), milestone: 10, from: 'b', to: 'a', text: 'Breakfast in bed on a slow morning' }],
  };
  return { ...content, chapters: [...content.chapters, chapter] };
}
