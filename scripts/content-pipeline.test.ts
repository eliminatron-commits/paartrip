// Eine neue Rätselvariante braucht nur eine Inhaltsdatei (und ihren Platz in der Reihenfolge des Kapitels):
// Der Bau nimmt sie auf, die Regeln spielen sie, die Logik der Art löst sie – ohne dass Code angefasst wird.
// Und eine Variante, die sich widerspricht, kommt gar nicht erst ins Bündel.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stepsToFinish } from '../shared/autoplay.ts';
import type { Chapter, Content, RulesContent, SvgArt } from '../shared/content-schema.ts';
import { PUZZLE_LOGIC, type PuzzleLogic } from '../shared/puzzles/index.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../shared/rules.ts';
import { nextDay } from '../shared/time.ts';
import { TEST_PREFIXES, TRIP_PREFIX } from './test-chapter.ts';
import { VOYAGE } from './voyage-journey.ts';

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'paartrip-content-'));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Kopie der echten Inhalte mit einer zusätzlichen Aufgabe am Ende von Kapitel 1; baut sie und liefert das Ergebnis. */
function buildWith(name: string, task: Record<string, unknown>): { ok: boolean; output: string; content: RulesContent | null } {
  const source = join(dir, name, 'content');
  const out = join(dir, name, 'generated');
  cpSync('content', source, { recursive: true });
  writeFileSync(join(source, 'chapter-1', 'tasks', `${String(task.id)}.json`), JSON.stringify(task, null, 2));
  const chapterPath = join(source, 'chapter-1', 'chapter.json');
  const chapter = JSON.parse(readFileSync(chapterPath, 'utf8')) as { taskOrder: string[] };
  chapter.taskOrder.push(String(task.id));
  writeFileSync(chapterPath, JSON.stringify(chapter, null, 2));
  try {
    const output = execFileSync(process.execPath, ['scripts/build-content.ts', source, out], { encoding: 'utf8', stdio: 'pipe' });
    return { ok: true, output, content: JSON.parse(readFileSync(join(out, 'content-rules.json'), 'utf8')) as RulesContent };
  } catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${failed.stdout ?? ''}${failed.stderr ?? ''}`, content: null };
  }
}

const variant = {
  id: 'extra-blind-maze-2',
  type: 'puzzle',
  kind: 'blind-maze',
  variant: 2,
  title: 'The cellar stairs',
  lead: 'a',
  // Eine Treppe von links unten nach rechts oben.
  data: { maze: ['###.G', '##..#', '#..##', '..###', 'S####'] },
};

describe('neue Rätselvariante als Inhaltsdatei', () => {
  it('wird ohne Codeänderung aufgenommen und ist bis zur Lösung spielbar', () => {
    const built = buildWith('good', variant);
    expect(built.output).toContain('Inhalte geprüft');
    expect(built.ok).toBe(true);
    const content = built.content!;
    const chapter = content.chapters[0]!;
    const task = chapter.tasks.at(-1)!;
    expect(task).toMatchObject({ id: variant.id, kind: 'blind-maze', variant: 2 });
    if (task.type !== 'puzzle') throw new Error('Rätsel erwartet');

    // Die Logik der Art löst die neue Variante …
    const logic = PUZZLE_LOGIC[task.kind] as PuzzleLogic<unknown, unknown>;
    expect(logic.isSolved(task.data, logic.solution(task.data))).toBe(true);

    // … und im Tagesablauf kommt sie an die Reihe und lässt sich von beiden abschließen.
    let day = '2027-01-11';
    const at = (): RuleContext => ({ content, now: `${day}T11:00:00.000Z` });
    let state = joinHouse(createHouse('house-1', 'Ada', at()), 'Bao', at())!;
    let n = 0;
    while (state.task?.taskId !== variant.id || state.task.completedAt === null) {
      const steps = stepsToFinish(state.task, chapter);
      expect(steps.length, `Aufgabe ${state.task?.taskId} hat keinen nächsten Schritt`).toBeGreaterThan(0);
      for (const step of steps) {
        const applied = applyAction(state, step.slot, { ...step.action, id: `pipeline-action-${++n}`, at: at().now }, at());
        expect(applied.result).toMatchObject({ outcome: 'applied' });
        state = applied.state;
      }
      if (state.task?.taskId === variant.id && state.task.completedAt !== null) break;
      day = nextDay(day);
      state = advance(state, at());
    }
    expect(state.done.at(-1)).toMatchObject({ taskId: variant.id, progress: { type: 'puzzle', solvedBy: 'b' } });
  });

  it('eine Variante, die sich nicht lösen lässt, bricht den Bau ab und nennt den Grund', () => {
    const built = buildWith('broken', { ...variant, id: 'extra-no-way', data: { maze: ['..#G', '.###', '....', 'S.#.'] } });
    expect(built.ok).toBe(false);
    expect(built.output).toContain('extra-no-way.json');
    expect(built.output).toContain('kein Weg');
  });

  it('eine Variante, die sich ohne Partner lösen ließe, bricht den Bau ebenfalls ab', () => {
    const built = buildWith('alone', { ...variant, id: 'extra-straight', data: { maze: ['...G', '.##.', '.##.', 'S...'] } });
    expect(built.ok).toBe(false);
    expect(built.output).toContain('ohne Partner lösbar');
  });
});

// ---------------------------------------------------------------- Reise-Kapitel (Phase 10)

type Files = Record<string, string>;

const svgOf = (width: number, height: number, name: string) => `<svg viewBox="0 0 ${width} ${height}"><rect id="${name}-r" width="10" height="10"/></svg>`;
const json = (value: unknown) => JSON.stringify(value, null, 2);
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

/** Die Dateien einer kleinen, stimmigen Reise (Pfade unter content/): Norden – Meer mit Schiff – Süden, je ein Halt. */
function tripFiles(): Files {
  const stop = (id: string, name: string, map: string) => ({
    [`chapter-1/stops/${id}.json`]: json({
      id,
      name,
      region: 'Somewhere',
      map,
      x: 100,
      y: 100,
      label: 'right',
      postcard: { crop: { x: 0, y: 0, width: 150, height: 100 }, text: words(20) },
    }),
    [`chapter-1/stops/${id}.svg`]: svgOf(1200, 150, id),
  });
  const map = (id: string, name: string, height: number, ferry?: unknown) => ({
    [`chapter-1/maps/${id}.json`]: json({ id, name, ...(ferry ? { ferry } : {}) }),
    [`chapter-1/maps/${id}.svg`]: svgOf(400, height, id),
  });
  return {
    'vi-terms.json': json([{ term: 'Một', meaning: 'one', where: ['x'] }]),
    'chapter-1/chapter.json': json({
      number: 1,
      kind: 'trip',
      title: 'Away',
      titleVi: 'Một',
      rooms: ['van', 'camp'],
      taskOrder: ['task-1', 'task-2'],
      milestones: [1, 2],
      build: { offerSize: 3, firstChooser: 'a', every: 2 },
    }),
    'chapter-1/rooms/van.json': json({ id: 'van', name: 'Van', spots: [{ id: 'van-1', kind: 'floor', x: 100, y: 90, size: 50 }] }),
    'chapter-1/rooms/van.svg': svgOf(400, 100, 'van'),
    'chapter-1/rooms/camp.json': json({ id: 'camp', name: 'Camp', outdoor: true, spots: [{ id: 'camp-1', kind: 'ground', x: 100, y: 45, size: 44 }] }),
    'chapter-1/rooms/camp.svg': svgOf(400, 50, 'camp'),
    'chapter-1/tasks/task-1.json': json({ id: 'task-1', type: 'reallife', title: 'T', text: 'Do it.', doer: 'both' }),
    'chapter-1/tasks/task-2.json': json({ id: 'task-2', type: 'reallife', title: 'U', text: 'Do it again.', doer: 'both' }),
    'chapter-1/story/scene-1.json': json({ id: 'scene-1', milestone: 1, title: 'S', text: words(60) }),
    'chapter-1/story/scene-2.json': json({ id: 'scene-2', milestone: 2, title: 'S', text: words(60) }),
    'chapter-1/pieces/chair.json': json({ id: 'chair', name: 'Chair', fits: ['floor'] }),
    'chapter-1/pieces/chair.svg': svgOf(100, 100, 'chair'),
    'chapter-1/coupons.json': json([
      { id: 'coupon-1', milestone: 1, from: 'a', to: 'b', text: 'Tea' },
      { id: 'coupon-2', milestone: 2, from: 'b', to: 'a', text: 'Cake' },
    ]),
    'chapter-1/route.json': json({ maps: ['north', 'sea', 'south'], stops: ['harbour', 'bay'] }),
    ...map('north', 'North', 200),
    ...map('sea', 'Sea', 60, { from: { x: 40, y: 50 }, to: { x: 360, y: 50 }, size: 40 }),
    'chapter-1/maps/sea.ferry.svg': svgOf(100, 100, 'sea-ferry'),
    ...map('south', 'South', 200),
    ...stop('harbour', 'Harbour', 'north'),
    ...stop('bay', 'Bay', 'south'),
  };
}

/** Schreibt die Dateien unter `<dir>/<name>/<root>` (ein Eintrag mit Wert null fällt weg) und liefert den Ordner. */
function writeTree(name: string, root: string, files: Record<string, string | null>): string {
  const base = join(dir, name, root);
  for (const [path, content] of Object.entries(files)) {
    if (content === null) continue;
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), content);
  }
  return base;
}

/** Baut die Inhalte unter `<dir>/<name>/content`; liefert Ausgabe und gebautes Bündel. */
function buildTree(name: string, files: Record<string, string | null>, options: { testChapter?: boolean } = {}) {
  const source = writeTree(name, 'content', files);
  const out = join(dir, name, 'generated');
  const flags = options.testChapter ? ['--with-test-chapter'] : [];
  try {
    const output = execFileSync(process.execPath, ['scripts/build-content.ts', source, out, ...flags], { encoding: 'utf8', stdio: 'pipe' });
    return { ok: true, output, out };
  } catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${failed.stdout ?? ''}${failed.stderr ?? ''}`, out };
  }
}

describe('Reise-Kapitel mit route.json, maps/ und stops/', () => {
  it('wird gebaut, und das Bündel enthält die Route samt Schiffszeichnung, der Worker-Teil nicht', () => {
    const built = buildTree('trip-good', tripFiles());
    expect(built.output).toContain('Inhalte geprüft');
    expect(built.ok).toBe(true);
    const content = JSON.parse(readFileSync(join(built.out, 'content.json'), 'utf8')) as Content;
    const route = content.chapters[0]!.route!;
    // Reihenfolge wie in route.json, nicht wie die Dateien im Ordner liegen.
    expect(route.maps.map((m) => m.id)).toEqual(['north', 'sea', 'south']);
    expect(route.stops.map((s) => s.id)).toEqual(['harbour', 'bay']);
    // Das Meeresband trägt das Schiff samt Zeichnung, die Landkarten nicht.
    const [north, sea, south] = route.maps;
    expect(sea!.ferry).toEqual({ from: { x: 40, y: 50 }, to: { x: 360, y: 50 }, size: 40 });
    expect(sea!.ferryArt).toEqual({ viewBox: '0 0 100 100', body: '<rect id="sea-ferry-r" width="10" height="10"/>' });
    expect(north!.ferryArt).toBeUndefined();
    expect(south!.ferryArt).toBeUndefined();
    expect(route.stops[0]!.art.viewBox).toBe('0 0 1200 150');
    expect(JSON.stringify(JSON.parse(readFileSync(join(built.out, 'content-rules.json'), 'utf8')))).not.toContain('harbour');
  });

  it('maps/ und stops/ mit Dateien, aber ohne route.json: abgelehnt, beide Ordner werden genannt', () => {
    const built = buildTree('trip-no-route', { ...tripFiles(), 'chapter-1/route.json': null });
    expect(built.ok).toBe(false);
    expect(built.output).toContain('maps/ enthält Dateien, aber route.json fehlt');
    expect(built.output).toContain('stops/ enthält Dateien, aber route.json fehlt');
  });

  it('ein Halt in route.json ohne Datei wird abgelehnt', () => {
    const built = buildTree('trip-missing-stop', { ...tripFiles(), 'chapter-1/route.json': json({ maps: ['north', 'sea', 'south'], stops: ['harbour', 'bay', 'lisbon'] }) });
    expect(built.ok).toBe(false);
    expect(built.output).toContain('Halt "lisbon" steht in route.json, aber die Datei fehlt oder ist fehlerhaft');
  });

  it('eine Halt-Datei, die route.json nicht nennt, wird abgelehnt', () => {
    const files = tripFiles();
    const built = buildTree('trip-loose-stop', {
      ...files,
      'chapter-1/stops/pier.json': files['chapter-1/stops/bay.json']!.replace('"bay"', '"pier"'),
      'chapter-1/stops/pier.svg': svgOf(1200, 150, 'pier'),
    });
    expect(built.ok).toBe(false);
    expect(built.output).toContain('Halt "pier" liegt als Datei vor, steht aber nicht in route.json');
  });

  it('eine Karte in route.json ohne Datei und eine Karten-Datei, die route.json nicht nennt, werden abgelehnt', () => {
    const files = tripFiles();
    const missing = buildTree('trip-missing-map', { ...files, 'chapter-1/route.json': json({ maps: ['north', 'sea', 'south', 'east'], stops: ['harbour', 'bay'] }) });
    expect(missing.ok).toBe(false);
    expect(missing.output).toContain('Karte "east" steht in route.json, aber die Datei fehlt oder ist fehlerhaft');
    const loose = buildTree('trip-loose-map', { ...files, 'chapter-1/route.json': json({ maps: ['north', 'sea'], stops: ['harbour', 'bay'] }) });
    expect(loose.ok).toBe(false);
    expect(loose.output).toContain('Karte "south" liegt als Datei vor, steht aber nicht in route.json');
  });

  it('ein Halt ohne Landschaft (.svg) wird mit Dateinamen abgelehnt', () => {
    const built = buildTree('trip-no-art', { ...tripFiles(), 'chapter-1/stops/bay.svg': null });
    expect(built.ok).toBe(false);
    expect(built.output).toMatch(/bay\.svg: Datei fehlt/);
  });
});

describe('Seereise mit boat.json, boat/, yards/, crossing.svg und einer Kurswahl', () => {
  const svg = ({ viewBox, body }: SvgArt) => `<svg viewBox="${viewBox}">${body}</svg>`;
  /** Die Test-Seereise als Dateien, so wie sie unter content/ lägen. */
  function voyageFiles(): Files {
    const files: Files = { 'vi-terms.json': json([{ term: 'Về nhà mình', meaning: 'going home', where: ['x'] }]) };
    const put = (path: string, value: unknown) => (files[`chapter-1/${path}`] = typeof value === 'string' ? value : json(value));
    const { tasks, story, pieces, coupons, rooms, route, opening, films = [], boat, ...chapter } = VOYAGE;
    put('chapter.json', { ...chapter, rooms: rooms.map((room) => room.id) });
    put('coupons.json', coupons);
    for (const task of tasks) put(`tasks/${task.id}.json`, task);
    for (const scene of story) put(`story/${scene.id}.json`, scene);
    for (const film of films) put(`films/${film.id}.json`, film);
    const drawn = (folder: string, { art, front, ...rest }: { id: string; art: SvgArt; front?: SvgArt | undefined }) => {
      put(`${folder}/${rest.id}.json`, rest);
      put(`${folder}/${rest.id}.svg`, svg(art));
      if (front) put(`${folder}/${rest.id}.front.svg`, svg(front));
    };
    for (const room of rooms) drawn('rooms', room);
    for (const piece of pieces) drawn('pieces', piece);
    for (const map of route.maps) drawn('maps', map);
    const fork = route.forks![0]!;
    for (const stop of [...route.stops, fork.other]) drawn('stops', stop);
    const { art, front, tasks: days } = route.crossing!;
    put('crossing.svg', svg(art));
    put('crossing.front.svg', svg(front!));
    put('route.json', {
      maps: route.maps.map((map) => map.id),
      stops: route.stops.map((stop, i) => (i === fork.at ? { fork: fork.question, captain: fork.captain, stops: [stop.id, fork.other.id] } : stop.id)),
      start: route.start,
      ways: route.ways,
      crossing: { tasks: days },
    });
    const { art: scene, front: before, ...text } = opening!;
    put('opening.json', text);
    put('opening.svg', svg(scene));
    put('opening.front.svg', svg(before));
    put('boat.json', { sizes: boat.sizes });
    put('boat/below.svg', svg(boat.below));
    for (const rig of boat.rigs) put(`boat/rigs/${rig.id}.svg`, svg(rig.art));
    for (const part of boat.parts) put(`boat/parts/${part.id}.svg`, svg(part.art));
    for (const yard of boat.yards) put(`yards/${yard.id}.json`, yard);
    return files;
  }

  it('wird aus Dateien genau so gebaut, wie die App sie braucht; der Worker bekommt kein Boot und keine Route', () => {
    const built = buildTree('voyage', voyageFiles());
    expect(built.output).toContain('Inhalte geprüft');
    const content = JSON.parse(readFileSync(join(built.out, 'content.json'), 'utf8')) as Content;
    const chapter = content.chapters[0]!;
    // Die Aufgaben, Stücke und Szenen liest der Bau in der Reihenfolge der Dateinamen; auf sie kommt es nicht an.
    const byId = <T extends { id: string }>(list: readonly T[]) => [...list].sort((x, y) => (x.id < y.id ? -1 : 1));
    const sorted = (c: Chapter) => ({ ...c, tasks: byId(c.tasks), story: byId(c.story), pieces: byId(c.pieces), films: byId(c.films ?? []), boat: { ...c.boat!, yards: byId(c.boat!.yards), parts: byId(c.boat!.parts), rigs: byId(c.boat!.rigs) } });
    expect(sorted(chapter)).toEqual(sorted(VOYAGE));
    const rules = readFileSync(join(built.out, 'content-rules.json'), 'utf8');
    expect(rules).not.toContain('viewBox');
    expect(rules).not.toContain('carpenter');
  });

  it.each<[string, Record<string, string | null>, string]>([
    ['ohne boat.json, aber mit Werft und Riggs', { 'chapter-1/boat.json': null }, 'boat.json fehlt'],
    ['ohne die Zeichnung unter Deck', { 'chapter-1/boat/below.svg': null }, 'boat.json braucht boat/below.svg'],
    ['ohne die Zeichnung der See', { 'chapter-1/crossing.svg': null }, 'crossing braucht crossing.svg'],
    ['mit einer Insel zur Wahl, die es nicht gibt', { 'chapter-1/stops/t5-reef.json': null, 'chapter-1/stops/t5-reef.svg': null, 'chapter-1/stops/t5-reef.front.svg': null }, 't5-reef'],
  ])('%s bricht der Bau ab', (name, change, message) => {
    const built = buildTree(`voyage-${name.replaceAll(/\W+/g, '-')}`, { ...voyageFiles(), ...change });
    expect(built.ok).toBe(false);
    expect(built.output).toContain(message);
  });
});

describe('Auftakt eines Kapitels: opening.json mit opening.svg und opening.front.svg', () => {
  const opening: Files = {
    'chapter-1/opening.json': json({ text: words(40) }),
    'chapter-1/opening.svg': svgOf(400, 540, 'opening'),
    'chapter-1/opening.front.svg': svgOf(400, 540, 'opening-front'),
  };

  it('kommt mit beiden Zeichnungen ins Bündel der App, nicht in das des Workers', () => {
    const built = buildTree('opening-good', { ...tripFiles(), ...opening });
    expect(built.output).toContain('Inhalte geprüft');
    const content = JSON.parse(readFileSync(join(built.out, 'content.json'), 'utf8')) as Content;
    expect(content.chapters[0]!.opening).toEqual({
      text: words(40),
      art: { viewBox: '0 0 400 540', body: '<rect id="opening-r" width="10" height="10"/>' },
      front: { viewBox: '0 0 400 540', body: '<rect id="opening-front-r" width="10" height="10"/>' },
    });
    expect(readFileSync(join(built.out, 'content-rules.json'), 'utf8')).not.toContain('opening');
  });

  it('fehlt eine der drei Dateien, bricht der Bau ab', () => {
    for (const missing of Object.keys(opening)) {
      const built = buildTree(`opening-without-${missing.split('/')[1]}`, { ...tripFiles(), ...opening, [missing]: null });
      expect(built.ok, missing).toBe(false);
      expect(built.output, missing).toContain(missing.endsWith('.json') ? 'Zeichnung zum Auftakt ohne opening.json' : 'opening.json braucht opening.svg und opening.front.svg');
    }
  });
});

describe('Testkapitel (nur mit --with-test-chapter): folgen auf die echten Kapitel und übernehmen die echte Reise', () => {
  /** Kopie der echten Inhalte, gebaut mit oder ohne Testkapitel. */
  function buildReal(name: string, testChapter: boolean): Content {
    const source = join(dir, name, 'content');
    const out = join(dir, name, 'generated');
    cpSync('content', source, { recursive: true });
    execFileSync(process.execPath, ['scripts/build-content.ts', source, out, ...(testChapter ? ['--with-test-chapter'] : [])], { encoding: 'utf8', stdio: 'pipe' });
    return JSON.parse(readFileSync(join(out, 'content.json'), 'utf8')) as Content;
  }
  const isTest = (chapter: Content['chapters'][number]) => TEST_PREFIXES.some((prefix) => chapter.taskOrder.every((id) => id.startsWith(prefix)));

  it('ohne --with-test-chapter bleiben es genau die Kapitel aus content/', () => {
    const content = buildReal('real-only', false);
    expect(content.chapters.map((c) => c.number)).toEqual(Array.from({ length: content.chapters.length }, (_, i) => i + 1));
    expect(content.chapters.some(isTest)).toBe(false);
    expect(content.chapters.map((c) => c.kind)).toEqual(['house', 'trip']);
  });

  it('mit --with-test-chapter stehen die Testkapitel hinter den echten; die Test-Reise hat Bus, Karten und Halte der echten Reise', () => {
    const real = buildReal('real-only-2', false);
    const content = buildReal('with-test', true);
    // Die echten Kapitel bleiben unverändert, danach kommen Haus, Reise, winziges Haus, Seereise und noch ein winziges Haus – gefunden über ihr Präfix.
    expect(content.chapters.slice(0, real.chapters.length)).toEqual(real.chapters);
    const tests = content.chapters.slice(real.chapters.length);
    expect(tests.map((c) => c.number)).toEqual(tests.map((_, i) => real.chapters.length + i + 1));
    expect(tests.map((c) => TEST_PREFIXES.findIndex((prefix) => c.taskOrder.every((id) => id.startsWith(prefix))))).toEqual([0, 1, 2, 3, 4]);

    const realTrip = real.chapters.find((c) => c.kind === 'trip')!;
    const testTrip = tests.find((c) => c.kind === 'trip')!;
    expect(testTrip.route!.stops.map((s) => s.id)).toEqual(realTrip.route!.stops.map((s) => `${TRIP_PREFIX}${s.id}`));
    expect(testTrip.route!.maps.map((m) => m.id)).toEqual(realTrip.route!.maps.map((m) => `${TRIP_PREFIX}${m.id}`));
    expect(testTrip.rooms.map((r) => r.id)).toEqual(realTrip.rooms.map((r) => `${TRIP_PREFIX}${r.id}`));
    expect(testTrip.rooms.map((r) => r.spots.length)).toEqual(realTrip.rooms.map((r) => r.spots.length));
    // Dekostücke gehören zu den Meilensteinen der echten Reise, nicht zu denen der Test-Reise: Ein einziges bleibt.
    expect(testTrip.pieces.filter((p) => p.milestone !== undefined)).toHaveLength(1);
    // Jede Platzart des Busses hat mehr Stücke als Plätze – so bleibt bis zum letzten Bauzug etwas zu wählen.
    const spots = testTrip.rooms.flatMap((r) => r.spots);
    for (const kind of new Set(spots.map((s) => s.kind))) {
      const places = spots.filter((s) => s.kind === kind).length;
      expect(testTrip.pieces.filter((p) => p.milestone === undefined && p.fits.includes(kind)).length, `Stücke für "${kind}" (${places} Plätze)`).toBeGreaterThan(places);
    }
  });

  it('ein Ordner drafts/ im Arbeitsverzeichnis wird nicht gelesen, auch nicht mit Testkapitel', () => {
    // Dort lagen die Entwürfe bis Phase 11, und nur der Bau mit Testkapitel las sie. Läse er sie wieder, bräche er an den kaputten Dateien ab.
    const at = join(dir, 'drafts-ignored');
    writeTree('drafts-ignored', 'drafts', { 'chapter-2/draft.json': '{ kaputt', 'chapter-2/chapter.json': '{ kaputt', 'chapter-2/route.json': '{ kaputt', 'vi-terms.json': '{ kaputt' });
    cpSync('content', join(at, 'content'), { recursive: true });
    const output = execFileSync(process.execPath, [resolve('scripts/build-content.ts'), 'content', 'out', '--with-test-chapter'], { cwd: at, encoding: 'utf8', stdio: 'pipe' });
    expect(output).toContain('Inhalte geprüft');
    expect(output).not.toMatch(/drafts|Entwurf/);
    expect(JSON.parse(readFileSync(join(at, 'out', 'content.json'), 'utf8'))).toEqual(buildReal('drafts-none', true));
  });
});
