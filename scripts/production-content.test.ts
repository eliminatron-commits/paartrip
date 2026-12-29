// Wächter: Das Testkapitel (scripts/test-chapter.ts → generated-next/) gelangt nie in App oder Worker, die
// veröffentlicht werden. Die bauen aus generated/, und das enthält genau die Kapitel aus content/.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { TEST_PREFIXES, TEST_TITLES } from './test-chapter.ts';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

it('generated/ enthält genau die Kapitel aus content/ und nichts aus dem Testkapitel', () => {
  const dirs = readdirSync('content').filter((name) => /^chapter-\d+$/.test(name));
  for (const file of ['generated/content.json', 'generated/content-rules.json']) {
    const text = readFileSync(file, 'utf8');
    const content = JSON.parse(text) as { chapters: { number: number }[] };
    expect(content.chapters.map((c) => `chapter-${c.number}`).sort(), file).toEqual(dirs.sort());
    for (const prefix of TEST_PREFIXES) expect(text, file).not.toContain(`"${prefix}`);
    for (const title of TEST_TITLES) expect(text, file).not.toContain(title);
  }
});

it('Kapitel 2 steckt mit Route und Zeichnungen im App-Bündel, der Worker bekommt davon nichts', () => {
  const app = JSON.parse(readFileSync('generated/content.json', 'utf8')) as { chapters: { number: number; kind: string; route?: { stops: { id: string; postcard: { text?: string } }[] } }[] };
  const trip = app.chapters.find((c) => c.kind === 'trip');
  expect(trip?.route?.stops.length, 'die Reise mit ihren Halten').toBeGreaterThan(0);

  const rulesText = readFileSync('generated/content-rules.json', 'utf8');
  const rules = JSON.parse(rulesText) as { chapters: Record<string, unknown>[] };
  expect(rules.chapters.length).toBe(app.chapters.length);
  // Keine Route, keine Szenen, kein Auftakt, keine Filme, kein Dach und keine Zeichnungen – nur, was die Spielregeln brauchen.
  for (const chapter of rules.chapters) {
    for (const key of ['route', 'story', 'roof', 'opening', 'films']) expect(chapter, key).not.toHaveProperty(key);
  }
  expect(rulesText).not.toMatch(/"(art|front|ferryArt|postcard|viewBox)"/);
  expect(rulesText).not.toContain('<svg');
  // Die Halte (ids) und die Texte ihrer Postkarten gehören nicht in das Worker-Bündel.
  for (const stop of trip?.route?.stops ?? []) {
    expect(rulesText, `Halt ${stop.id}`).not.toContain(`"${stop.id}"`);
    const texts = Object.values(stop.postcard).filter((value): value is string => typeof value === 'string' && value.length > 8);
    for (const text of texts) expect(rulesText, `Postkarte von ${stop.id}`).not.toContain(JSON.stringify(text).slice(1, -1));
  }
});

it('kein Bau- und kein Testschritt liest drafts/, und der Ordner enthält kein Kapitel mehr', () => {
  expect(existsSync('drafts') ? readdirSync('drafts').filter((name) => /^chapter-/.test(name)) : []).toEqual([]);
  // Diese Datei sucht nach dem Ordner, content-pipeline.test.ts legt einen kaputten an, um zu zeigen, dass ihn niemand liest.
  const naming = ['production-content.test.ts', 'content-pipeline.test.ts'].map((name) => join('scripts', name));
  const steps = [...['scripts', 'shared', 'src', 'worker/src', 'worker/test', 'e2e'].flatMap(files), 'vite.config.ts', 'playwright.config.ts', 'package.json'].filter(
    (path) => /\.(ts|svelte|json)$/.test(path) && !naming.includes(path),
  );
  expect(steps.length).toBeGreaterThan(100);
  for (const path of steps) expect(readFileSync(path, 'utf8'), path).not.toMatch(/drafts/);
});

it('nichts, was veröffentlicht wird, importiert das Testkapitel oder generated-next/', () => {
  const shipped = [...files('src'), ...files('shared'), ...files('worker/src')].filter((path) => /\.(ts|svelte)$/.test(path) && !/\.test\.ts$/.test(path));
  expect(shipped.length).toBeGreaterThan(20);
  for (const path of shipped) {
    const text = readFileSync(path, 'utf8');
    expect(text, path).not.toMatch(/(from|import\()\s*['"][^'"]*(test-chapter|test-voyage|generated-next|test\/next|drafts\/)/);
  }
  // Der veröffentlichte Worker hat seinen Einstieg in worker/src/ und seine Inhalte aus generated/.
  expect(readFileSync('worker/wrangler.jsonc', 'utf8')).toMatch(/"main": "src\/index.ts"/);
  expect(readFileSync('worker/src/index.ts', 'utf8')).toMatch(/generated\/content-rules\.json/);
});
