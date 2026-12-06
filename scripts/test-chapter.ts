// NUR FÜR TESTS: ein zweites Kapitel, abgeleitet aus Kapitel 1, damit sich der Kapitelwechsel durchspielen
// lässt, bevor es echte Inhalte für Kapitel 2 gibt. Es entsteht nur mit `--with-test-chapter` und nur nach
// generated-next/ (npm run content:next) – nie nach generated/, aus dem App und Worker veröffentlicht werden.
// scripts/production-content.test.ts wacht darüber, dass nichts aus src/, shared/ oder worker/src/ es importiert.
//
// Absichtlich dieselben Meilenstein-Nummern wie in Kapitel 1 (5 und 10): So fällt auf, wo ein Kapitelfilter fehlt.
import type { Chapter, Content, SvgArt } from '../shared/content-schema.ts';

export const TEST_PREFIX = 't2-';
const TASKS = 10;

const renamed = (id: string) => `${TEST_PREFIX}${id}`;

/** Zeichnungs-ids der Datei `fileId` bekommen das Präfix – auch jeder Verweis darauf (url(#…), href="#…"). */
function renameArt(art: SvgArt, fileId: string): SvgArt {
  const escaped = fileId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { ...art, body: art.body.replace(new RegExp(`(id="|#)${escaped}-`, 'g'), `$1${TEST_PREFIX}${fileId}-`) };
}

export function withTestChapter(content: Content): Content {
  const first = content.chapters[0];
  if (!first) throw new Error('Kapitel 1 fehlt');
  const number = content.chapters.length + 1;

  const tasks = first.tasks.slice(0, TASKS).map((task) => ({ ...task, id: renamed(task.id) }));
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
