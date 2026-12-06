// Baut die App dreimal nach dist-e2e/ – wie zwei aufeinanderfolgende Deploys mit verschiedenen Commits.
// Der Update-Test tauscht v1 gegen v2 aus und erwartet den Update-Hinweis.
// v1 und v2 sprechen den lokal gestarteten Worker an (Port wie in playwright.config.ts).
// Der dritte Build, `next`, ist nur für e2e/chapters.spec.ts: Er liest das Bündel mit Testkapitel
// (generated-next/, npm run content:next) und spricht einen zweiten lokalen Worker an, der es ebenfalls kennt.
// Er entsteht nur hier und nur mit PAARTRIP_CONTENT=next; vite.config.ts bricht ab, wenn die Adresse nicht lokal ist.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const VERSIONS = { v1: 'e2e0001', v2: 'e2e0002' };
const API_URL = 'http://localhost:8788';
/** Port des Workers mit Testkapitel, wie in playwright.config.ts. */
const NEXT_API_URL = 'http://localhost:8789';

function build(dir: string, env: Record<string, string>): void {
  execSync(`npx vite build --outDir dist-e2e/${dir} --emptyOutDir --logLevel warn`, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

for (const [dir, sha] of Object.entries(VERSIONS)) build(dir, { GITHUB_SHA: sha, VITE_API_URL: API_URL });
build('next', { GITHUB_SHA: 'e2e0003', VITE_API_URL: NEXT_API_URL, PAARTRIP_CONTENT: 'next' });

// Gegenprobe: Das Testkapitel steckt im Build `next` und in keinem der anderen.
function mentions(dir: string, text: string): boolean {
  const walk = (path: string): boolean =>
    statSync(path).isDirectory() ? readdirSync(path).some((name) => walk(join(path, name))) : /\.(js|html)$/.test(path) && readFileSync(path, 'utf8').includes(text);
  return walk(`dist-e2e/${dir}`);
}
if (!mentions('next', 'Test Chapter')) throw new Error('dist-e2e/next enthält das Testkapitel nicht');
for (const dir of Object.keys(VERSIONS)) {
  if (mentions(dir, 'Test Chapter')) throw new Error(`dist-e2e/${dir} enthält das Testkapitel`);
}
console.log('E2E-Builds fertig: dist-e2e/v1, dist-e2e/v2, dist-e2e/next');
