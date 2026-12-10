// Baut generated/content.json (App) und generated/content-rules.json (Worker) aus den Datendateien
// unter content/ und prüft sie dabei gegen das Schema.
// Fehlerhafte Inhalte brechen den Lauf ab – so kommt nichts Ungeprüftes in App oder Worker.
// Neue Kapitel (content/chapter-N/) und neue Dateien werden ohne Codeänderung aufgenommen.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { z } from 'zod';
import {
  type Chapter,
  chapterFileSchema,
  checkComplete,
  checkContent,
  type Content,
  couponsFileSchema,
  mapFileSchema,
  parseSvg,
  pieceFileSchema,
  type Route,
  routeFileSchema,
  roomFileSchema,
  stopFileSchema,
  storySceneSchema,
  type SvgArt,
  taskSchema,
  toRulesContent,
  viTermsFileSchema,
} from '../shared/content-schema.ts';
import { type TripDraft, withTestChapter } from './test-chapter.ts';

// Ohne Angaben: content/ → generated/. Tests übergeben eigene Ordner: node scripts/build-content.ts <Inhalte> <Ziel>
// `--with-test-chapter` hängt die Testkapitel aus scripts/test-chapter.ts an – nur für generated-next/ (Tests). Nur dann
// wird auch drafts/ gelesen: Zeichnungen und Begriffe für Kapitel 2, solange es noch nicht fertig ist (Phase 11 verschiebt
// drafts/chapter-2 nach content/). So steht nichts aus drafts/ in generated/, aus dem App und Worker veröffentlicht werden.
const args = process.argv.slice(2);
const WITH_TEST_CHAPTER = args.includes('--with-test-chapter');
const [ROOT = 'content', OUT_DIR = 'generated', DRAFTS = 'drafts'] = args.filter((arg) => !arg.startsWith('--'));
if (WITH_TEST_CHAPTER && resolve(OUT_DIR) === resolve('generated')) {
  console.error('Das Testkapitel kommt nie nach generated/ – daraus werden App und Worker veröffentlicht.');
  process.exit(1);
}
const problems: string[] = [];

async function readJson<T>(schema: z.ZodType<T>, path: string): Promise<T | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    problems.push(`${path}: ${(error as Error).message}`);
    return null;
  }
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    problems.push(`${path}: ${issue.path.join('.') || '(Wurzel)'} – ${issue.message}`);
  }
  return null;
}

/** Alle *.json eines Ordners. Die id muss dem Dateinamen entsprechen, damit Einträge auffindbar bleiben. */
async function readItems<T extends { id: string }>(schema: z.ZodType<T>, dir: string): Promise<T[]> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json')).sort();
  const items: T[] = [];
  for (const name of names) {
    const path = join(dir, name);
    const item = await readJson(schema, path);
    if (!item) continue;
    if (item.id !== basename(name, '.json')) problems.push(`${path}: id "${item.id}" passt nicht zum Dateinamen`);
    items.push(item);
  }
  return items;
}

/** Hängt jedem Eintrag die gleichnamige .svg-Datei als Inline-SVG an. */
async function withArt<T extends { id: string }>(items: T[], dir: string): Promise<(T & { art: SvgArt })[]> {
  const result: (T & { art: SvgArt })[] = [];
  for (const item of items) {
    const path = join(dir, `${item.id}.svg`);
    const source = await readFile(path, 'utf8').catch(() => null);
    const art = source === null ? 'Datei fehlt' : parseSvg(source);
    if (typeof art === 'string') problems.push(`${path}: ${art}`);
    else result.push({ ...item, art });
  }
  return result;
}

/** Eine Zeichnung, die es nicht geben muss: null, wenn die Datei fehlt. */
async function optionalArt(path: string): Promise<SvgArt | null> {
  const source = await readFile(path, 'utf8').catch(() => null);
  if (source === null) return null;
  const art = parseSvg(source);
  if (typeof art !== 'string') return art;
  problems.push(`${path}: ${art}`);
  return null;
}

/** Löst eine id-Liste aus chapter.json (bzw. `file`) gegen die vorhandenen Dateien auf, in Listenreihenfolge. */
function pick<T extends { id: string }>(ids: string[], items: T[], label: string, dir: string, file = 'chapter.json'): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const picked: T[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (item) picked.push(item);
    else problems.push(`${dir}: ${label} "${id}" steht in ${file}, aber die Datei fehlt oder ist fehlerhaft`);
  }
  for (const item of items) {
    if (!ids.includes(item.id)) problems.push(`${dir}: ${label} "${item.id}" liegt als Datei vor, steht aber nicht in ${file}`);
  }
  return picked;
}

/** Räume samt Zeichnung; was über den Stücken liegt (Licht, Vordergrund), steht in einer zweiten Datei daneben. */
async function readRooms(dir: string): Promise<Chapter['rooms']> {
  const backs = await withArt(await readItems(roomFileSchema, join(dir, 'rooms')), join(dir, 'rooms'));
  const rooms: Chapter['rooms'] = [];
  for (const room of backs) {
    const front = await optionalArt(join(dir, 'rooms', `${room.id}.front.svg`));
    rooms.push(front ? { ...room, front } : room);
  }
  return rooms;
}

/**
 * Route einer Reise: route.json nennt Karten (maps/) und Halte (stops/) in Reihenfolge. null, wenn es keine
 * route.json gibt – dann dürfen auch maps/ und stops/ nichts enthalten.
 */
async function readRoute(dir: string): Promise<Route | null> {
  const path = join(dir, 'route.json');
  const exists = await readFile(path, 'utf8').then(() => true, () => false);
  const loose = async (sub: string) => (await readdir(join(dir, sub)).catch(() => [] as string[])).filter((n) => n.endsWith('.json'));
  if (!exists) {
    for (const sub of ['maps', 'stops']) if ((await loose(sub)).length > 0) problems.push(`${dir}: ${sub}/ enthält Dateien, aber route.json fehlt`);
    return null;
  }
  const file = await readJson(routeFileSchema, path);
  const read = await withArt(await readItems(mapFileSchema, join(dir, 'maps')), join(dir, 'maps'));
  const maps: Route['maps'] = [];
  for (const map of read) {
    const ferryArt = await optionalArt(join(dir, 'maps', `${map.id}.ferry.svg`));
    maps.push(ferryArt ? { ...map, ferryArt } : map);
  }
  const stops = await withArt(await readItems(stopFileSchema, join(dir, 'stops')), join(dir, 'stops'));
  if (!file) return null;
  return { maps: pick(file.maps, maps, 'Karte', dir, 'route.json'), stops: pick(file.stops, stops, 'Halt', dir, 'route.json') };
}

async function readChapter(dir: string): Promise<Chapter | null> {
  const file = await readJson(chapterFileSchema, join(dir, 'chapter.json'));
  const tasks = await readItems(taskSchema, join(dir, 'tasks'));
  const story = await readItems(storySceneSchema, join(dir, 'story'));
  const rooms = await readRooms(dir);
  const pieces = await withArt(await readItems(pieceFileSchema, join(dir, 'pieces')), join(dir, 'pieces'));
  const route = await readRoute(dir);
  const coupons = (await readJson(couponsFileSchema, join(dir, 'coupons.json'))) ?? [];
  const roof = await optionalArt(join(dir, 'roof.svg'));
  if (!file) return null;
  if (basename(dir) !== `chapter-${file.number}`) problems.push(`${dir}: number ${file.number} passt nicht zum Ordnernamen`);
  return {
    ...file,
    rooms: pick(file.rooms, rooms, 'Raum', dir),
    tasks: pick(file.taskOrder, tasks, 'Aufgabe', dir),
    story,
    pieces,
    coupons,
    ...(roof ? { roof } : {}),
    // Nur ausgeben, was es gibt: Kapitel ohne Route bleiben im Bündel unverändert.
    ...(route ? { route } : {}),
  };
}

/** drafts/chapter-2: Bus, Route und Stil-Stücke des noch nicht fertigen Kapitels 2 – nur für das Reise-Testkapitel. */
async function readTripDraft(dir: string): Promise<TripDraft | null> {
  const order = await readJson(z.strictObject({ rooms: z.array(z.string()).min(1) }), join(dir, 'draft.json'));
  const rooms = await readRooms(dir);
  const pieces = await withArt(await readItems(pieceFileSchema, join(dir, 'pieces')), join(dir, 'pieces'));
  const route = await readRoute(dir);
  if (!order || !route) {
    problems.push(`${dir}: Entwurf unvollständig (draft.json und route.json)`);
    return null;
  }
  return { rooms: pick(order.rooms, rooms, 'Raum', dir, 'draft.json'), route, pieces };
}

const chapterDirs = (await readdir(ROOT, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && /^chapter-\d+$/.test(entry.name))
  .map((entry) => entry.name)
  .sort((x, y) => Number(x.slice(8)) - Number(y.slice(8)));

const chapters: Chapter[] = [];
for (const name of chapterDirs) {
  const chapter = await readChapter(join(ROOT, name));
  if (chapter) chapters.push(chapter);
}
const viTerms = (await readJson(viTermsFileSchema, join(ROOT, 'vi-terms.json'))) ?? [];
const read: Content = { chapters, viTerms };
let content: Content = read;
if (WITH_TEST_CHAPTER && chapters.length > 0) {
  const draft = await readTripDraft(join(DRAFTS, 'chapter-2'));
  const draftTerms = (await readJson(viTermsFileSchema, join(DRAFTS, 'vi-terms.json'))) ?? [];
  if (draft) content = withTestChapter({ chapters, viTerms: [...viTerms, ...draftTerms] }, draft);
}

if (chapters.length === 0) problems.push(`${ROOT}: kein Kapitel gefunden`);
// Bezüge zwischen den Dateien und Vollständigkeit erst prüfen, wenn jede Datei für sich stimmt.
if (problems.length === 0) problems.push(...checkContent(content), ...checkComplete(content));

if (problems.length > 0) {
  console.error(`Inhalte fehlerhaft (${problems.length}):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });
await writeFile(join(OUT_DIR, 'content.json'), JSON.stringify(content));
// Der Worker braucht nur, was die Spielregeln brauchen – ohne Zeichnungen und Story-Texte.
await writeFile(join(OUT_DIR, 'content-rules.json'), JSON.stringify(toRulesContent(content)));
const count = (select: (chapter: Chapter) => unknown[]) => content.chapters.reduce((sum, c) => sum + select(c).length, 0);
console.log(
  `Inhalte geprüft${WITH_TEST_CHAPTER ? ' (mit Testkapitel)' : ''}: ${content.chapters.length} Kapitel, ${count((c) => c.tasks)} Aufgaben, ${count((c) => c.pieces)} Stücke, ` +
    `${count((c) => c.story)} Szenen, ${viTerms.length} vietnamesische Begriffe.`,
);
