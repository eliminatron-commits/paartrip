// Der Zustand des Durchlaufs und die Handgriffe, die jede Aufgabenart braucht.
import { expect, type Page } from '@playwright/test';
import type { Slot } from '../../shared/model.ts';
import { type Phone, returnToApp } from '../phones.ts';
import type { Shape } from './photos.ts';
import type { Plan } from './questions.ts';

export const OTHER: Record<Slot, Slot> = { a: 'b', b: 'a' };
export const SLOTS: Slot[] = ['a', 'b'];

/** Was ein Spieler zu einer Notiz- oder Foto-Aufgabe beigetragen hat. */
export interface Contribution {
  text: string | null;
  shape: Shape | null;
}

/** Ein geheimer Gutschein, den einer vorher hinterlegt hat. */
export interface Deposit {
  from: Slot;
  to: Slot;
  text: string;
  /** Der Meilenstein, den die App der Karte nennt ("Opens after N tasks"). */
  milestone: number;
}

export interface Run {
  a: Phone;
  b: Phone;
  /** Nummer der laufenden Aufgabe (ab 1). */
  n: number;
  /** Ab dem letzten Schritt der laufenden Aufgabe: Die Antwort darauf darf das Geschenk des Meilensteins schon nennen. */
  closing: boolean;
  /** Was gespielt wurde – daraus erwartet das Tagebuch seine Einträge. */
  questions: Map<string, Plan>;
  shared: Map<string, Partial<Record<Slot, Contribution>>>;
  deposits: Deposit[];
  /** Stücke im Bus: gesetzt über Bauzüge und Dekostücke. */
  standing: number;
  /** Wohin welches Stück gesetzt wurde (Stück → Platz). */
  placed: Map<string, string>;
}

export const phoneOf = (run: Run, slot: Slot): Phone => (slot === 'a' ? run.a : run.b);

/** Der Bus-Bereich auf Home. */
export const bus = (page: Page) => page.getByTestId('bus');
/** Die Stücke, die im Haus bzw. im Bus stehen (Home zeigt immer nur eines davon). */
export const standingPieces = (page: Page) => page.locator('svg[data-piece][data-spot]');
export const scene = (page: Page) => page.getByTestId('milestone');

/**
 * Holt den neuen Stand: "Refresh" in der Kopfleiste. Liegt eine Meilenstein-Szene über der App – auch eine, die erst mit
 * diesem Abgleich kommt –, erreicht man den Knopf nicht: Dann löst die Rückkehr in die App denselben Abgleich aus.
 */
export async function sync(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Refresh' });
  if (!(await scene(page).isVisible())) {
    try {
      await button.click({ timeout: 3000 });
      await expect(button).not.toHaveAttribute('aria-busy', 'true');
      return;
    } catch {
      // Die Szene ist inzwischen da und liegt über dem Knopf.
    }
  }
  const reply = page.waitForResponse((response) => response.url().endsWith('/sync'), { timeout: 10_000 }).catch(() => null);
  await returnToApp(page);
  await reply;
}

/** Gleicht ab, bis `check` stimmt – der andere Spieler hat seinen Schritt vielleicht erst ein paar Augenblicke später beim Server. */
export async function catchUp(page: Page, check: () => Promise<void>): Promise<void> {
  // toPass meldet nur den Ablauf der Zeit; der Fehler des letzten Versuchs sagt, woran es lag.
  let last: unknown;
  try {
    await expect(async () => {
      try {
        await sync(page);
        await check();
      } catch (error) {
        last = error;
        throw error;
      }
    }).toPass({ timeout: 30_000, intervals: [200, 500, 1000] });
  } catch (error) {
    throw new Error(`${(error as Error).message}\nLetzter Fehler:\n${last instanceof Error ? last.message : String(last)}`);
  }
}

