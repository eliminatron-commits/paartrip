import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { SPLASH_SCREENS, splashFile, splashMedia } from './scripts/splash-sizes.ts';

// Repo-Pfad auf GitHub Pages: https://<user>.github.io/paartrip/
// base, scope und start_url müssen übereinstimmen, sonst laden Assets und Service Worker nicht.
const BASE = '/paartrip/';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Commit für die Versionszeile: im Workflow aus GITHUB_SHA, lokal aus Git.
function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

/** Setzt je iPhone-Größe den Verweis auf ihr Startbild in die Seite (Bilder: scripts/gen-assets.ts). */
function startupImages(): Plugin {
  return {
    name: 'paartrip-startup-images',
    transformIndexHtml: () =>
      SPLASH_SCREENS.map((screen) => ({
        tag: 'link',
        attrs: { rel: 'apple-touch-startup-image', media: splashMedia(screen), href: BASE + splashFile(screen) },
        injectTo: 'head' as const,
      })),
  };
}

/**
 * NUR FÜR DEN E2E-TEST DES KAPITELWECHSELS (PAARTRIP_CONTENT=next, gesetzt von e2e/build-versions.ts): Die App liest
 * dann statt generated/ das Bündel aus generated-next/ (npm run content:next, mit Testkapitel). Der Verweis steht
 * nur hier, in keiner Quelldatei der App; ohne die Umgebungsvariable gibt es dieses Plugin nicht.
 */
function testContent(): Plugin {
  const swap = new Map(['content.json', 'content-rules.json'].map((file) => [resolve('generated', file), resolve('generated-next', file)]));
  return {
    name: 'paartrip-test-content',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !/generated\/content(-rules)?\.json$/.test(source)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      const target = resolved && swap.get(resolve(resolved.id));
      return target ?? null;
    },
  };
}

/**
 * NUR FÜR DEN E2E-TEST DER ALTEN APP (PAARTRIP_CONTENT=old, gesetzt von e2e/build-versions.ts): Die App liest dasselbe
 * Bündel aus generated/, aber ohne sein letztes Kapitel – so, wie die App auf den iPhones ist, bevor jemand auf "Update"
 * tippt, während der Worker das neue Kapitel schon liefert. Das Kapitel wird erst beim Bauen herausgenommen; es entsteht
 * keine Datei. Der Verweis steht nur hier; ohne die Umgebungsvariable gibt es dieses Plugin nicht.
 * PAARTRIP_CONTENT=played nimmt stattdessen alles nach Kapitel 2 heraus, gleich wie viele Kapitel es inzwischen gibt: die
 * App, die genau die Kapitel kennt, die in shared/fixtures/house-before-chapter3.json gespielt sind (e2e/past-chapters.spec.ts).
 */
function oldContent(end: number): Plugin {
  const files = new Map(['content.json', 'content-rules.json'].map((file) => [resolve('generated', file), file]));
  // Die Kennung endet bewusst nicht auf .json, sonst läse das JSON-Plugin den Inhalt noch einmal als JSON.
  const prefix = '\0paartrip-old-content:';
  return {
    name: 'paartrip-old-content',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !/generated\/content(-rules)?\.json$/.test(source)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      const file = resolved && files.get(resolve(resolved.id));
      return file ? prefix + file.replace(/\.json$/, '') : null;
    },
    load(id) {
      if (!id.startsWith(prefix)) return null;
      const bundle = JSON.parse(readFileSync(resolve('generated', `${id.slice(prefix.length)}.json`), 'utf8')) as { chapters: unknown[] };
      return `export default ${JSON.stringify({ ...bundle, chapters: bundle.chapters.slice(0, end) })};`;
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Ohne Adresse des Workers wäre ein veröffentlichter Build nutzlos – lieber gar nicht bauen.
  if (command === 'build' && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL fehlt: Adresse des Workers in .env.production eintragen oder als Umgebungsvariable setzen.');
  }
  // Ein Build mit Testkapitel darf nie veröffentlicht werden: Er spricht nur mit einem Worker auf diesem Rechner.
  const nextContent = process.env.PAARTRIP_CONTENT === 'next';
  const oldBundle = process.env.PAARTRIP_CONTENT === 'old';
  const playedBundle = process.env.PAARTRIP_CONTENT === 'played';
  for (const [active, name, what] of [[nextContent, 'next', 'Testkapitel'], [oldBundle, 'old', 'Bündel ohne letztes Kapitel'], [playedBundle, 'played', 'Bündel nur mit Kapitel 1 und 2']] as const) {
    if (active && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(env.VITE_API_URL ?? '')) {
      throw new Error(`PAARTRIP_CONTENT=${name} (${what}) braucht VITE_API_URL auf localhost – so ein Build gehört nie auf einen Server.`);
    }
  }
  return {
    base: BASE,
    define: {
      // Die Build-Zeit macht jeden Build byteweise neu – so erkennt der Browser jeden Deploy als Update.
      __APP_VERSION__: JSON.stringify(pkg.version),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
      __COMMIT__: JSON.stringify(commit()),
      // Griff an den Film für die Browser-Tests (src/film/player.svelte.ts); dieselbe Sperre auf localhost wie das Testkapitel.
      __TEST_HOOKS__: JSON.stringify(nextContent),
    },
    plugins: [
      ...(nextContent ? [testContent()] : []),
      ...(oldBundle ? [oldContent(-1)] : []),
      ...(playedBundle ? [oldContent(2)] : []),
      svelte(),
      startupImages(),
      // In Vitest wird kein Service Worker gebaut.
      ...(process.env.VITEST
        ? []
        : [
            VitePWA({
              strategies: 'injectManifest',
              srcDir: 'src',
              filename: 'sw.ts',
              // Registrierung und Update-Ablauf steuert src/lib/update.svelte.ts von Hand.
              injectRegister: false,
              manifest: {
                id: BASE,
                name: 'Nhà Mình – PaarTrip',
                short_name: 'PaarTrip',
                description: 'A little house the two of you build together.',
                lang: 'en',
                display: 'standalone',
                orientation: 'portrait',
                start_url: BASE,
                scope: BASE,
                theme_color: '#1F4E5A',
                background_color: '#FAF3E7',
                icons: [
                  { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                  { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                  { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                ],
              },
              injectManifest: {
                rollupFormat: 'iife',
                globPatterns: ['**/*.{js,css,html,svg,png,woff2,m4a}'],
                // Die drei Lieder (public/music, je rund 2,3 MB) gehören zum Offline-Stand; die Vorgabe von 2 MB ließe sie aus.
                maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
                // Startbilder holt iOS beim Ablegen auf dem Home-Bildschirm; im Precache wären sie nur Ballast.
                globIgnores: ['splash/**'],
              },
            }),
          ]),
    ],
    test: {
      include: ['shared/**/*.test.ts', 'src/**/*.test.ts', 'scripts/**/*.test.ts', 'worker/**/*.test.ts'],
    },
  };
});
