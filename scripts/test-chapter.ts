// NUR FÜR TESTS: Kapitel hinter den echten, abgeleitet aus Kapitel 1 und der echten Reise, damit sich der
// Kapitelwechsel und die Reise-Oberfläche mit kurzen Kapiteln durchspielen lassen. Sie entstehen nur mit
// `--with-test-chapter` und nur nach generated-next/ (npm run content:next) – nie nach generated/, aus dem App und Worker veröffentlicht werden.
// scripts/production-content.test.ts wacht darüber, dass nichts aus src/, shared/ oder worker/src/ es importiert.
//
// Die Testkapitel folgen auf die echten Kapitel (ihre Nummern hängen davon ab, wie viele es gibt) und tragen ein
// Präfix: Wer sie sucht, sucht über das Präfix, nie über die Nummer.
//
// Absichtlich dieselben Meilenstein-Nummern wie in Kapitel 1 (5 und 10): So fällt auf, wo ein Kapitelfilter fehlt.
// Vorne stehen je eine Frage jeder Antwortart, die Kapitel 1 nicht hat (Phase 8), dann eine Foto-Aufgabe für beide
// und eine Notiz für einen (Phase 9), danach Aufgaben aus Kapitel 1.
//
// Gibt es unter den echten Kapiteln eine Reise (seit Phase 11: Kapitel 2), kommen zwei weitere Kapitel dazu:
// "Test Trip" (t3-) ist eine Reise mit Bus, Karten und Halten der echten Reise und eigenen, kurzen Halten;
// t4- ist ein winziges Haus danach – nur damit sich die abgeschlossene Reise ansehen lässt.
//
// Dahinter liegt "Test Voyage" (t5-), eine Seereise mit Auftakt und Filmen (Kapitel 3, Phase C): drei Halte zu je zwei
// Aufgaben, alle Zeichnungen nur einfarbige Flächen. Ihre Filme malen das Bild von „Casting off“ und lesen dessen Drehbuch aus
// test-film.json – je einer zu jedem Anlass. t6- ist wieder ein winziges Haus danach.
import { type Chapter, type Content, filmFileSchema, type FilmScript, type KnowMeTask, type Piece, type Route, type ShareTask, type SvgArt, type Task } from '../shared/content-schema.ts';
import testFilm from './test-film.json' with { type: 'json' };

export const TEST_PREFIX = 't2-';
export const TRIP_PREFIX = 't3-';
export const EPILOGUE_PREFIX = 't4-';
export const VOYAGE_PREFIX = 't5-';
export const HARBOUR_PREFIX = 't6-';
/** Alle Präfixe der Testkapitel in Spielreihenfolge; nichts davon darf in generated/ stehen. */
export const TEST_PREFIXES = [TEST_PREFIX, TRIP_PREFIX, EPILOGUE_PREFIX, VOYAGE_PREFIX, HARBOUR_PREFIX];
export const TEST_TITLES = ['Test Chapter', 'Test Trip', 'Test Epilogue', 'Test Voyage', 'Test Harbour'];

const TASKS = 10;

const renamed = (id: string) => `${TEST_PREFIX}${id}`;

/** Je eine Frage der Antwortarten seit Phase 8; "Dies oder das" ist eine Auswahl mit genau zwei Antworten. */
export const FORMAT_QUESTIONS: KnowMeTask[] = [
  { id: renamed('knowme-either'), type: 'knowme', question: 'Mountains or the sea?', answer: { kind: 'choice', options: ['Mountains', 'The sea'] } },
  { id: renamed('knowme-who'), type: 'knowme', question: 'Which of us is more likely to sleep through the alarm?', answer: { kind: 'who' } },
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
function renameArt(art: SvgArt, fileId: string, prefix = TEST_PREFIX): SvgArt {
  const escaped = fileId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { ...art, body: art.body.replace(new RegExp(`(id="|#)${escaped}-`, 'g'), `$1${prefix}${fileId}-`) };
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
  const withHouse: Content = { ...content, chapters: [...content.chapters, chapter] };
  const real = content.chapters.find((c) => c.kind === 'trip' && c.route);
  if (!real?.route) return withHouse;
  const harbour = epilogue(first, number + 4, HARBOUR_PREFIX, 'Test Harbour');
  return {
    // Der Untertitel des Films steht (noch) in keinem echten Kapitel.
    viTerms: [...withHouse.viTerms, { term: VOYAGE_TERM, meaning: 'on the way back to our own home', where: ['Test Voyage'] }],
    chapters: [
      ...withHouse.chapters,
      testTrip(first, real, real.route, number + 1),
      epilogue(first, number + 2, EPILOGUE_PREFIX, 'Test Epilogue'),
      testVoyage(first, number + 3),
      // Wenige Stücke genügen: Das Test-Bündel liegt nahe an der Grenze des Precache (vite.config.ts).
      { ...harbour, pieces: harbour.pieces.slice(0, 5) },
    ],
  };
}

// ---------------------------------------------------------------- Test-Reise (t3-)

/** Halte zu je zwei Aufgaben: kurz genug für schnelle Tests, Meilenstein 10 trifft trotzdem den aus Kapitel 1 und 2. */
const TRIP_LEG = 2;

/**
 * Stücke aus Kapitel 1 für den Bus: was am Zaun hing, hängt jetzt unter der Markise; Bodenstücke gehen auch aufs Dach.
 * Der Bus hat keinen Boden (floor), was drinnen auf dem Boden stand, steht daneben (ground). Möbel (seating, kitchen,
 * bed, bunk, curtain, ceiling) kommen nur aus den Stücken der echten Reise.
 */
const BUS_FITS: Record<string, string[]> = { fence: ['awning'], ground: ['ground', 'roof'], wall: ['wall'], surface: ['surface'], floor: ['ground'] };

function renamedRoom(room: Chapter['rooms'][number], prefix: string): Chapter['rooms'][number] {
  return {
    ...room,
    id: `${prefix}${room.id}`,
    art: renameArt(room.art, room.id, prefix),
    ...(room.front ? { front: renameArt(room.front, room.id, prefix) } : {}),
    spots: room.spots.map((spot) => ({ ...spot, id: `${prefix}${spot.id}` })),
  };
}

function testTrip(first: Chapter, real: Chapter, realRoute: Route, number: number): Chapter {
  const p = TRIP_PREFIX;
  const stops = realRoute.stops;
  const total = stops.length * TRIP_LEG;
  // Je Halt zwei Aufgaben. Vorne die, die ins Tagebuch gehören (Foto, Frage, Notiz, Frage), dazwischen eine Aufgabe im
  // echten Leben und ein Rätsel – die gehören nicht hinein.
  const own: Task[] = [SHARE_TASKS[0], FORMAT_QUESTIONS[0], SHARE_TASKS[1], FORMAT_QUESTIONS[1]].flatMap((task) => (task ? [{ ...task, id: `${p}${task.id.slice(TEST_PREFIX.length)}` }] : []));
  const borrowed = first.tasks.slice(0, total - own.length).map((task) => ({ ...task, id: `${p}${task.id}` }));
  const tasks = [...own, ...borrowed];
  const milestones = stops.map((_, i) => (i + 1) * TRIP_LEG);

  const rooms = real.rooms.map((room) => renamedRoom(room, p));
  const kinds = new Set(rooms.flatMap((room) => room.spots.map((spot) => spot.kind)));
  const deco = first.pieces.find((piece) => piece.milestone === 5);
  if (!deco) throw new Error('Kapitel 1 hat kein Dekostück an Meilenstein 5');
  const busFits = (fits: string[]) => [...new Set(fits.flatMap((kind) => BUS_FITS[kind] ?? []))].filter((kind) => kinds.has(kind));
  const pieces: Piece[] = [
    ...first.pieces.filter((piece) => piece.milestone === undefined).map((piece) => ({ ...piece, id: `${p}${piece.id}`, fits: busFits(piece.fits), art: renameArt(piece.art, piece.id, p) })),
    // Die Dekostücke der echten Reise gehören zu deren Meilensteinen, nicht zu denen der Test-Reise.
    ...real.pieces.filter((piece) => piece.milestone === undefined).map((piece) => ({ ...piece, id: `${p}${piece.id}`, art: renameArt(piece.art, piece.id, p) })),
    // Ein Dekostück am ersten Halt, damit auch im Bus eines auf seinen Platz wartet.
    { ...deco, id: `${p}${deco.id}`, fits: busFits(deco.fits), milestone: TRIP_LEG, art: renameArt(deco.art, deco.id, p) },
  ].filter((piece) => piece.fits.length > 0);

  const route: Route = {
    maps: realRoute.maps.map((map) => ({
      ...map,
      id: `${p}${map.id}`,
      art: renameArt(map.art, map.id, p),
      ...(map.ferryArt ? { ferryArt: renameArt(map.ferryArt, map.id, p) } : {}),
    })),
    stops: stops.map((stop) => ({ ...stop, id: `${p}${stop.id}`, map: `${p}${stop.map}`, art: renameArt(stop.art, stop.id, p) })),
  };
  // Zwölf Szenen aus den sechs von Kapitel 1, jede zweimal.
  const story = milestones.map((milestone, i) => {
    const scene = first.story[i % first.story.length];
    if (!scene) throw new Error('Kapitel 1 hat keine Szenen');
    return { ...scene, id: `${p}${scene.id}-${i + 1}`, milestone };
  });
  // Feste Gutscheine an allen Meilensteinen außer dem ersten (dort liegt das Dekostück), abwechselnd.
  const coupons = milestones.slice(1).map((milestone, i) => ({
    id: `${p}fixed-${milestone}`,
    milestone,
    from: i % 2 === 0 ? ('a' as const) : ('b' as const),
    to: i % 2 === 0 ? ('b' as const) : ('a' as const),
    text: `A small surprise for stop ${i + 2}`,
  }));

  return {
    number,
    kind: 'trip',
    title: 'Test Trip',
    titleVi: first.titleVi,
    rooms,
    taskOrder: tasks.map((task) => task.id),
    milestones,
    build: { ...first.build, every: 3 },
    tasks,
    story,
    pieces,
    coupons,
    route,
  };
}

// ---------------------------------------------------------------- Test-Seereise mit Filmen (t5-)

const VOYAGE_TERM = 'Về nhà mình';

/** Eine einfarbige Zeichnung: Hier geht es nicht ums Aussehen, und das Test-Bündel soll klein bleiben. */
const flat = (width: number, height: number, ...bands: string[]): SvgArt => ({
  viewBox: `0 0 ${width} ${height}`,
  body: bands.map((color, i) => `<rect y="${(i * height) / bands.length}" width="${width}" height="${height / bands.length}" fill="${color}"/>`).join(''),
});

function testVoyage(first: Chapter, number: number): Chapter {
  const p = VOYAGE_PREFIX;
  const script = filmFileSchema.parse(testFilm);
  const film = (id: string, title: string, when: FilmScript['when']): FilmScript => ({ ...script, id: `${p}${id}`, title, when });

  const own: Task[] = [...FORMAT_QUESTIONS.slice(0, 2), ...SHARE_TASKS].map((task) => ({ ...task, id: `${p}${task.id.slice(TEST_PREFIX.length)}` }));
  const borrowed = first.tasks.slice(0, 2).map((task) => ({ ...task, id: `${p}${task.id}` }));
  const tasks = [...own, ...borrowed];
  const milestones = [2, 4, 6];
  const stops: Route['stops'] = (['pier', 'island', 'cape'] as const).map((id, i) => ({
    id: `${p}${id}`,
    name: ['Test Pier', 'Test Island', 'Test Cape'][i]!,
    region: 'Test Sea',
    map: `${p}sea`,
    x: 100 + 100 * (i % 2),
    y: 60 + 80 * i,
    label: 'right',
    postcard: { crop: { x: 300, y: 0, width: 450, height: 300 }, text: 'Greetings from a stop that only exists for testing. The sea is flat, the sky is flat, and we like it here.' },
    art: flat(1200, 300, '#1F4E5A', '#C98B7B', ['#2F7C86', '#3E8E7E', '#5B7FA6'][i]!),
  }));
  return {
    number,
    kind: 'trip',
    title: 'Test Voyage',
    titleVi: VOYAGE_TERM,
    rooms: [{ id: `${p}deck`, name: 'Deck', spots: [1, 2, 3, 4].map((n) => ({ id: `${p}deck-ground-${n}`, kind: 'ground', x: 80 * n, y: 260, size: 60 })), art: flat(400, 300, '#7A4A2E') }],
    taskOrder: tasks.map((task) => task.id),
    milestones,
    build: { ...first.build, every: 3 },
    tasks,
    story: milestones.map((milestone, i) => ({ ...first.story[i]!, id: `${p}${first.story[i]!.id}`, milestone })),
    pieces: ['rope', 'crate', 'bucket', 'anchor', 'barrel'].map((id) => ({ id: `${p}${id}`, name: `Test ${id}`, fits: ['ground'], art: flat(100, 100, '#C9A36B') })),
    coupons: milestones.map((milestone) => ({ id: `${p}fixed-${milestone}`, milestone, from: 'a' as const, to: 'b' as const, text: 'A small surprise at sea' })),
    opening: { text: OPENING_TEXT, art: flat(440, 520, '#2F7C86'), front: { viewBox: '0 0 440 520', body: '<rect x="120" y="330" width="200" height="80" fill="#F3E3C8"/>' } },
    route: { maps: [{ id: `${p}sea`, name: 'Test Sea', art: flat(400, 300, '#2F7C86') }], stops },
    films: [
      film('film-opening', 'Casting off', { at: 'opening' }),
      film('film-island', 'The Turn', { at: 'arrive', stop: `${p}island` }),
      film('film-room', 'One More Room', { at: 'milestone', milestone: 4 }),
      film('film-cape', 'Two Bottles', { at: 'arrive', stop: `${p}cape` }),
    ],
  };
}

const OPENING_TEXT = 'A small boat lies at the pier. It only exists for testing, but it does not mind. Somebody has put a rope on board, and somebody else has already lost it. You two take the oars and look at each other. It is time to go.';

// ---------------------------------------------------------------- ein winziges Haus nach einer Reise (t4-, t6-)

function epilogue(first: Chapter, number: number, p: string, title: string): Chapter {
  const room = first.rooms.find((r) => r.outdoor) ?? first.rooms[0];
  const task = first.tasks.find((t) => t.type === 'knowme');
  const scene = first.story[0];
  if (!room || !task || !scene) throw new Error('Kapitel 1 fehlt ein Raum, eine Frage oder eine Szene');
  const kinds = new Set(room.spots.map((spot) => spot.kind));
  const pieces = first.pieces
    .filter((piece) => piece.milestone === undefined && piece.fits.some((kind) => kinds.has(kind)))
    .map((piece) => ({ ...piece, id: `${p}${piece.id}`, art: renameArt(piece.art, piece.id, p) }));
  return {
    number,
    kind: 'house',
    title,
    titleVi: first.titleVi,
    rooms: [renamedRoom(room, p)],
    taskOrder: [`${p}${task.id}`],
    milestones: [1],
    build: first.build,
    tasks: [{ ...task, id: `${p}${task.id}` }],
    story: [{ ...scene, id: `${p}${scene.id}`, milestone: 1 }],
    pieces,
    coupons: [{ id: `${p}fixed-1`, milestone: 1, from: 'a', to: 'b', text: 'One more slow breakfast together' }],
  };
}
