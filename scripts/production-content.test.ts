// Wächter: Das Testkapitel (scripts/test-chapter.ts → generated-next/) gelangt nie in App oder Worker, die
// veröffentlicht werden. Die bauen aus generated/, und das enthält genau die Kapitel aus content/.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { TEST_PREFIX } from './test-chapter.ts';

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
    expect(text, file).not.toContain(`"${TEST_PREFIX}`);
    expect(text, file).not.toContain('Test Chapter');
  }
});

it('nichts, was veröffentlicht wird, importiert das Testkapitel oder generated-next/', () => {
  const shipped = [...files('src'), ...files('shared'), ...files('worker/src')].filter((path) => /\.(ts|svelte)$/.test(path) && !/\.test\.ts$/.test(path));
  expect(shipped.length).toBeGreaterThan(20);
  for (const path of shipped) {
    const text = readFileSync(path, 'utf8');
    expect(text, path).not.toMatch(/(from|import\()\s*['"][^'"]*(test-chapter|generated-next|test\/next)/);
  }
  // Der veröffentlichte Worker hat seinen Einstieg in worker/src/ und seine Inhalte aus generated/.
  expect(readFileSync('worker/wrangler.jsonc', 'utf8')).toMatch(/"main": "src\/index.ts"/);
  expect(readFileSync('worker/src/index.ts', 'utf8')).toMatch(/generated\/content-rules\.json/);
});
