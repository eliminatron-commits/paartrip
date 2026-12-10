// Wächter: Das Testkapitel (scripts/test-chapter.ts → generated-next/) gelangt nie in App oder Worker, die
// veröffentlicht werden. Die bauen aus generated/, und das enthält genau die Kapitel aus content/.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { TEST_PREFIXES } from './test-chapter.ts';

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
    for (const title of ['Test Chapter', 'Test Trip', 'Test Epilogue']) expect(text, file).not.toContain(title);
  }
});

it('nichts aus drafts/ (Kapitel 2, solange es nicht fertig ist) steht in generated/', () => {
  const ids = files('drafts')
    .filter((path) => path.endsWith('.json') && !/(draft|route|vi-terms).json$/.test(path))
    .map((path) => (JSON.parse(readFileSync(path, 'utf8')) as { id: string }).id);
  const terms = (JSON.parse(readFileSync('drafts/vi-terms.json', 'utf8')) as { term: string }[]).map((t) => t.term);
  expect(ids.length).toBeGreaterThan(10);
  for (const file of ['generated/content.json', 'generated/content-rules.json']) {
    const text = readFileSync(file, 'utf8');
    for (const id of ids) expect(text, `${file}: ${id}`).not.toContain(`"${id}`);
    for (const term of terms) expect(text, `${file}: ${term}`).not.toContain(term);
    expect(text, file).not.toContain('"route"');
  }
});

it('nichts, was veröffentlicht wird, importiert das Testkapitel oder generated-next/', () => {
  const shipped = [...files('src'), ...files('shared'), ...files('worker/src')].filter((path) => /\.(ts|svelte)$/.test(path) && !/\.test\.ts$/.test(path));
  expect(shipped.length).toBeGreaterThan(20);
  for (const path of shipped) {
    const text = readFileSync(path, 'utf8');
    expect(text, path).not.toMatch(/(from|import\()\s*['"][^'"]*(test-chapter|generated-next|test\/next|drafts\/)/);
  }
  // Der veröffentlichte Worker hat seinen Einstieg in worker/src/ und seine Inhalte aus generated/.
  expect(readFileSync('worker/wrangler.jsonc', 'utf8')).toMatch(/"main": "src\/index.ts"/);
  expect(readFileSync('worker/src/index.ts', 'utf8')).toMatch(/generated\/content-rules\.json/);
});
