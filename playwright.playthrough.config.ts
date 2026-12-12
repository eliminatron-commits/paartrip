// Eigener Lauf für e2e/playthrough.spec.ts: das ganze Kapitel 2 mit den echten Inhalten auf zwei iPhones, Tag für Tag.
// Er dauert lange und gehört deshalb nicht zu `npm run test:e2e` und nicht in den Workflow: `npm run test:playthrough`.
// Build und Worker sind dieselben wie im Hauptlauf (playwright.config.ts: dist-e2e/v1, Worker auf Port 8788 mit echten
// Inhalten); ein schon laufender Server wird weiterverwendet.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const ORIGIN = `http://localhost:${PORT}`;
const API_PORT = 8788;

// WebKit mit iPhone-Kennung; 440×956 wie im Hauptlauf (Sichtprüfung laut Vorgabe).
const IPHONE = { ...devices['iPhone 15 Pro Max'], viewport: { width: 440, height: 956 } };

export default defineConfig({
  testDir: 'e2e',
  testMatch: ['playthrough.spec.ts'],
  forbidOnly: !!process.env.CI,
  // Sechzig Tage mit je zwei Geräten, Bildern und Prüfungen: eine Stunde ist reichlich, ein Abbruch früher wäre unnötig.
  timeout: 60 * 60_000,
  // Der Durchlauf ist ein einziger Test; ein Abgleich unter Last braucht mehr als die üblichen fünf Sekunden.
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `${ORIGIN}/paartrip/`,
    trace: 'retain-on-failure',
    // Ohne Grenze wartet ein Klick auf einen Knopf, den es nicht gibt, bis zum Ende der Stunde: Ein Fehler soll nach Sekunden kommen.
    actionTimeout: 30_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: 'webkit-playthrough', use: IPHONE }],
  webServer: [
    {
      command: `node e2e/serve.ts dist-e2e/v1 ${PORT}`,
      url: `${ORIGIN}/paartrip/`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Der echte Worker, lokal gestartet, mit frischer Datenbank.
      command: `node e2e/api-server.ts ${API_PORT} ${ORIGIN}`,
      url: `http://localhost:${API_PORT}/`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
