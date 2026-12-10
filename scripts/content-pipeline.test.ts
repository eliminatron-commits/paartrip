// Eine neue Rätselvariante braucht nur eine Inhaltsdatei (und ihren Platz in der Reihenfolge des Kapitels):
// Der Bau nimmt sie auf, die Regeln spielen sie, die Logik der Art löst sie – ohne dass Code angefasst wird.
// Und eine Variante, die sich widerspricht, kommt gar nicht erst ins Bündel.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stepsToFinish } from '../shared/autoplay.ts';
import type { Content, RulesContent } from '../shared/content-schema.ts';
import { PUZZLE_LOGIC, type PuzzleLogic } from '../shared/puzzles/index.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../shared/rules.ts';
import { nextDay } from '../shared/time.ts';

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

/** Baut die Inhalte unter `<dir>/<name>/content` (Entwürfe unter `.../drafts`); liefert Ausgabe und gebautes Bündel. */
function buildTree(name: string, files: Record<string, string | null>, options: { drafts?: Record<string, string | null>; testChapter?: boolean } = {}) {
  const source = writeTree(name, 'content', files);
  const drafts = writeTree(name, 'drafts', options.drafts ?? {});
  const out = join(dir, name, 'generated');
  const flags = options.testChapter ? ['--with-test-chapter'] : [];
  try {
    const output = execFileSync(process.execPath, ['scripts/build-content.ts', source, out, drafts, ...flags], { encoding: 'utf8', stdio: 'pipe' });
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

describe('Entwurf der Reise (drafts/, nur mit --with-test-chapter)', () => {
  const INCOMPLETE = 'Entwurf unvollständig (draft.json und route.json)';
  const incomplete: Record<string, Record<string, string | null>> = {
    'ohne route.json': { 'chapter-2/draft.json': json({ rooms: ['van'] }), 'chapter-2/rooms/van.json': json({ id: 'van', name: 'Van', spots: [{ id: 'van-1', kind: 'floor', x: 1, y: 1, size: 44 }] }), 'chapter-2/rooms/van.svg': svgOf(400, 100, 'van') },
    'ohne draft.json': { 'chapter-2/route.json': json({ maps: ['north'], stops: ['harbour'] }) },
  };

  it.each(Object.entries(incomplete))('ein Entwurf %s bricht den Bau mit Testkapitel ab und sagt es', (name, drafts) => {
    const built = buildTree(`draft-${name.replaceAll(' ', '-')}`, tripFiles(), { drafts, testChapter: true });
    expect(built.ok).toBe(false);
    expect(built.output).toContain(INCOMPLETE);
  });

  it('ohne --with-test-chapter wird drafts/ nicht gelesen: derselbe unvollständige Entwurf stört den Bau nicht', () => {
    const built = buildTree('draft-ignored', tripFiles(), { drafts: incomplete['ohne route.json']!, testChapter: false });
    expect(built.ok).toBe(true);
    expect(built.output).not.toContain(INCOMPLETE);
  });
});
