import { defineConfig, devices } from '@playwright/test';
import { timeLimit } from './e2e/time-limit.ts';

const PORT = 4173;
const ORIGIN = `http://localhost:${PORT}`;
const URL = `${ORIGIN}/paartrip/`;
// Dieselbe Adresse schreibt e2e/build-versions.ts als VITE_API_URL in die Test-Builds.
const API_PORT = 8788;

// Der Kapitelwechsel hat eine eigene Umgebung (nur Tests, nie veröffentlicht): der Build dist-e2e/next mit
// dem Testkapitel und ein zweiter lokaler Worker, der es kennt. Die Ports: weder von Browsern gesperrt noch von
// den übrigen Tests belegt; die Adresse des Workers steht auch in e2e/build-versions.ts.
const NEXT_PORT = 4175;
const NEXT_ORIGIN = `http://localhost:${NEXT_PORT}`;
const NEXT_URL = `${NEXT_ORIGIN}/paartrip/`;
const NEXT_API_PORT = 8789;

// Die alte App (e2e/old-app.spec.ts): Der Build dist-e2e/old kennt das letzte Kapitel noch nicht, ein dritter lokaler Worker
// mit den echten Inhalten schon. Den statischen Server auf OLD_PORT startet die Spec selbst, damit sie den zweiten Deploy
// (dist-e2e/current) nachstellen kann; die Adresse des Workers steht auch in e2e/build-versions.ts.
const OLD_PORT = 4176;
const OLD_ORIGIN = `http://localhost:${OLD_PORT}`;
const OLD_URL = `${OLD_ORIGIN}/paartrip/`;
const OLD_API_PORT = 8790;

// WebKit mit iPhone-Kennung; 440×956 entspricht den großen iPhones (Sichtprüfung laut Vorgabe).
const IPHONE = { ...devices['iPhone 15 Pro Max'], viewport: { width: 440, height: 956 } };

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // Zwei Geräte, mehrere Abgleiche: Einzelne Tests brauchen allein bis zu 27 s; unter Last risse die Vorgabe von 30 s.
  timeout: timeLimit(60_000),
  // Wie lange eine einzelne Prüfung auf ihr Ergebnis wartet (lokal die Vorgabe von Playwright).
  expect: { timeout: timeLimit(5000) },
  reporter: 'list',
  // Eingefrorene Bildschirme (e2e/frozen.ts): auf jedem Rechner dieselbe Datei, ohne Zusatz für System oder Projekt.
  snapshotPathTemplate: '{testDir}/frozen/{arg}{ext}',
  use: {
    baseURL: URL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'webkit-iphone',
      testIgnore: ['chapters.spec.ts', 'question-formats.spec.ts', 'share.spec.ts', 'trip.spec.ts', 'journal.spec.ts', 'past-chapters.spec.ts', 'film.spec.ts', 'film-trip.spec.ts', 'voyage.spec.ts', 'old-app.spec.ts', 'playthrough.spec.ts'],
      use: IPHONE,
    },
    {
      // Kapitelwechsel, Frageformate, Notizen, Fotos, Filme und Seereise mit Testkapitel: eigener Build, eigener Worker (metadata.api sagt e2e/phones.ts, wohin die Hilfsrouten gehen).
      name: 'webkit-chapters',
      testMatch: ['chapters.spec.ts', 'question-formats.spec.ts', 'share.spec.ts', 'trip.spec.ts', 'journal.spec.ts', 'past-chapters.spec.ts', 'film.spec.ts', 'film-trip.spec.ts', 'voyage.spec.ts'],
      testIgnore: ['playthrough.spec.ts'],
      metadata: { api: `http://localhost:${NEXT_API_PORT}` },
      use: { ...IPHONE, baseURL: NEXT_URL },
    },
    {
      // Die App ohne das letzte Kapitel gegen einen Worker, der es liefert; die Spec tauscht später gegen den Build mit dem ganzen Bündel.
      name: 'webkit-old-app',
      testMatch: ['old-app.spec.ts'],
      testIgnore: ['playthrough.spec.ts'],
      metadata: { api: `http://localhost:${OLD_API_PORT}` },
      use: { ...IPHONE, baseURL: OLD_URL },
    },
  ],
  webServer: [
    {
      command: `node e2e/serve.ts dist-e2e/v1 ${PORT}`,
      url: URL,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Der echte Worker, lokal gestartet, mit frischer Datenbank.
      command: `node e2e/api-server.ts ${API_PORT} ${ORIGIN}`,
      url: `http://localhost:${API_PORT}/`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `node e2e/serve.ts dist-e2e/next ${NEXT_PORT}`,
      url: NEXT_URL,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Derselbe Worker mit dem Testkapitel (Argument `next`).
      command: `node e2e/api-server.ts ${NEXT_API_PORT} ${NEXT_ORIGIN} next`,
      url: `http://localhost:${NEXT_API_PORT}/`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Der echte Worker mit den echten Inhalten, für die alte App; er nimmt Anfragen von deren Server an.
      command: `node e2e/api-server.ts ${OLD_API_PORT} ${OLD_ORIGIN}`,
      url: `http://localhost:${OLD_API_PORT}/`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
