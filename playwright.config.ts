import { defineConfig, devices } from '@playwright/test';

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

// WebKit mit iPhone-Kennung; 440×956 entspricht den großen iPhones (Sichtprüfung laut Vorgabe).
const IPHONE = { ...devices['iPhone 15 Pro Max'], viewport: { width: 440, height: 956 } };

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // Zwei Geräte, mehrere Abgleiche: Einzelne Tests brauchen allein bis zu 27 s; unter Last risse die Vorgabe von 30 s.
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: URL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'webkit-iphone',
      testIgnore: ['chapters.spec.ts', 'question-formats.spec.ts', 'share.spec.ts', 'trip.spec.ts', 'journal.spec.ts'],
      use: IPHONE,
    },
    {
      // Kapitelwechsel, Frageformate, Notizen und Fotos mit Testkapitel: eigener Build, eigener Worker (metadata.api sagt e2e/phones.ts, wohin die Hilfsrouten gehen).
      name: 'webkit-chapters',
      testMatch: ['chapters.spec.ts', 'question-formats.spec.ts', 'share.spec.ts', 'trip.spec.ts', 'journal.spec.ts'],
      metadata: { api: `http://localhost:${NEXT_API_PORT}` },
      use: { ...IPHONE, baseURL: NEXT_URL },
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
  ],
});
