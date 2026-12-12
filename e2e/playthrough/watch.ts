// Was den ganzen Durchlauf über mitläuft: Konsolenfehler, Verborgenes in Serverantworten und der ruhige Abgleich.
import { expect, type Page } from '@playwright/test';
import { localApi, syncStatus } from '../phones.ts';

/** Sammelt console-Fehler und Fehler der Seite (pageerror). Erwartete Netzfehler gibt es im Durchlauf nicht. */
export interface ErrorWatch {
  /** Alles, was seit dem letzten Aufruf gemeldet wurde. */
  take(): string[];
  /** Hört auf zu sammeln (vor dem Teil ohne Netz). */
  stop(): void;
}

export function watchErrors(page: Page): ErrorWatch {
  let found: string[] = [];
  let on = true;
  page.on('console', (message) => {
    if (on && message.type() === 'error') found.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => {
    if (on) found.push(`pageerror: ${error.message}`);
  });
  return {
    take: () => {
      const taken = found;
      found = [];
      return taken;
    },
    stop: () => {
      on = false;
    },
  };
}

/**
 * Liest jede Antwort des Servers an dieses Gerät und merkt sich, wenn darin ein Text steht, der dort noch nicht stehen
 * darf (der feste Gutschein vor seinem Meilenstein, der geheime vor dem Öffnen). Was verborgen ist, sagt `hidden` – es
 * wird in dem Augenblick gefragt, in dem die Antwort eintrifft.
 */
export interface LeakWatch {
  /** Wartet, bis alle bisherigen Antworten gelesen sind; liefert die Funde und wie viele Antworten durchsucht wurden. */
  check(): Promise<{ leaks: string[]; read: number }>;
}

export function watchLeaks(page: Page, hidden: () => string[]): LeakWatch {
  const api = localApi();
  const reading: Promise<void>[] = [];
  const leaks: string[] = [];
  let read = 0;
  page.on('response', (response) => {
    const url = response.url();
    // Fotos sind Bilddaten, nie Text eines Gutscheins.
    if (!url.startsWith(api) || url.includes('/photos/')) return;
    const secrets = hidden();
    if (secrets.length === 0) return;
    reading.push(
      response
        .text()
        .then((text) => {
          read += 1;
          for (const secret of secrets) if (text.includes(secret)) leaks.push(`${url}: "${secret.slice(0, 30)}…"`);
        })
        // Eine Antwort, die sich nicht lesen lässt, ist kein Beweis, dass nichts darin stand.
        .catch((error: Error) => void leaks.push(`${url}: nicht lesbar (${error.message})`)),
    );
  });
  return {
    check: async () => {
      await Promise.all(reading.splice(0));
      const result = { leaks: leaks.splice(0), read };
      read = 0;
      return result;
    },
  };
}

/** Der Abgleich ist ruhig: nichts wartet, kein Fehler, nichts abgelehnt, kein Hinweis auf Probleme. */
export async function expectSyncQuiet(page: Page, where: string): Promise<void> {
  await expect(syncStatus(page), `${where}: Abgleich`).toHaveText('Up to date.');
  await expect(page.getByTestId('rejected-note'), `${where}: abgelehnte Aktion`).toHaveCount(0);
  await expect(page.getByText("Couldn't sync"), `${where}: Abgleich-Hinweis`).toHaveCount(0);
}
