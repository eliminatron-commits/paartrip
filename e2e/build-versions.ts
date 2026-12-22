// Baut die App dreimal nach dist-e2e/ – wie zwei aufeinanderfolgende Deploys mit verschiedenen Commits.
// Der Update-Test tauscht v1 gegen v2 aus und erwartet den Update-Hinweis.
// v1 und v2 sprechen den lokal gestarteten Worker an (Port wie in playwright.config.ts).
// Der dritte Build, `next`, ist nur für e2e/chapters.spec.ts: Er liest das Bündel mit Testkapitel
// (generated-next/, npm run content:next) und spricht einen zweiten lokalen Worker an, der es ebenfalls kennt.
// Er entsteht nur hier und nur mit PAARTRIP_CONTENT=next; vite.config.ts bricht ab, wenn die Adresse nicht lokal ist.
// `known` spricht mit demselben Worker, kennt aber nur Kapitel 1 und 2 (PAARTRIP_CONTENT=played) – die App, die noch kein
// Update hat, während beim Paar Kapitel 3 schon läuft (e2e/past-chapters.spec.ts). Ausgeliefert wird er unter der Adresse
// von `next` (phones.ts, `build`).
// Dazu kommen zwei Bauten für e2e/old-app.spec.ts (dritter lokaler Worker, echte Inhalte): `old` ist die App, wie sie auf den
// iPhones ist, bevor jemand auf "Update" tippt – das Bündel ohne sein letztes Kapitel (PAARTRIP_CONTENT=old) –, `current` die
// App mit dem ganzen Bündel. Der Worker kennt in beiden Fällen alle Kapitel.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const VERSIONS = { v1: 'e2e0001', v2: 'e2e0002' };
const API_URL = 'http://localhost:8788';
/** Port des Workers mit Testkapitel, wie in playwright.config.ts. */
const NEXT_API_URL = 'http://localhost:8789';
/** Port des Workers für die Specs der alten App, wie in playwright.config.ts. */
const OLD_API_URL = 'http://localhost:8790';

function build(dir: string, env: Record<string, string>): void {
  execSync(`npx vite build --outDir dist-e2e/${dir} --emptyOutDir --logLevel warn`, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

for (const [dir, sha] of Object.entries(VERSIONS)) build(dir, { GITHUB_SHA: sha, VITE_API_URL: API_URL });
build('next', { GITHUB_SHA: 'e2e0003', VITE_API_URL: NEXT_API_URL, PAARTRIP_CONTENT: 'next' });
build('known', { GITHUB_SHA: 'e2e0006', VITE_API_URL: NEXT_API_URL, PAARTRIP_CONTENT: 'played' });
build('old', { GITHUB_SHA: 'e2e0004', VITE_API_URL: OLD_API_URL, PAARTRIP_CONTENT: 'old' });
build('current', { GITHUB_SHA: 'e2e0005', VITE_API_URL: OLD_API_URL });

// Gegenprobe: Das Testkapitel steckt im Build `next` und in keinem der anderen.
function mentions(dir: string, text: string): boolean {
  const walk = (path: string): boolean =>
    statSync(path).isDirectory() ? readdirSync(path).some((name) => walk(join(path, name))) : /\.(js|html)$/.test(path) && readFileSync(path, 'utf8').includes(text);
  return walk(`dist-e2e/${dir}`);
}
if (!mentions('next', 'Test Chapter')) throw new Error('dist-e2e/next enthält das Testkapitel nicht');
for (const dir of [...Object.keys(VERSIONS), 'known']) {
  if (mentions(dir, 'Test Chapter')) throw new Error(`dist-e2e/${dir} enthält das Testkapitel`);
}
// Gegenprobe: Der Titel des letzten Kapitels steckt in `current` und nicht in `old` (Titel aus den Inhalten, nicht fest verdrahtet).
const chapters = (JSON.parse(readFileSync('generated/content.json', 'utf8')) as { chapters: { title: string }[] }).chapters;
const lastTitle = chapters.at(-1)?.title;
if (chapters.length < 2 || !lastTitle) throw new Error('Für den Build `old` braucht es mindestens zwei Kapitel');
if (chapters.slice(0, -1).some((chapter) => chapter.title === lastTitle)) throw new Error('Der Titel des letzten Kapitels kommt schon früher vor – die Gegenprobe wäre wertlos');
if (!mentions('current', lastTitle)) throw new Error(`dist-e2e/current enthält das letzte Kapitel nicht ("${lastTitle}")`);
if (mentions('old', lastTitle)) throw new Error(`dist-e2e/old enthält das letzte Kapitel ("${lastTitle}")`);
console.log('E2E-Builds fertig: dist-e2e/v1, dist-e2e/v2, dist-e2e/next, dist-e2e/known, dist-e2e/old, dist-e2e/current');
