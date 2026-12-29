// Zustand der Oberfläche, der nicht zum Spielstand gehört: welcher Bildschirm offen ist und ob gerade
// ein Stück auf seinen Platz wartet. Geht beim Schließen der App verloren – das ist gewollt.

import type { BoatView } from '../../shared/boat.ts';

export type Tab = 'home' | 'today' | 'gifts';

/** Ein Stück sucht einen Platz: aus einem Bauzug oder beim Umstellen (auch das Dekostück aus einem Geschenk). */
export type Placing = { kind: 'turn'; turn: number; pieceId: string } | { kind: 'move'; pieceId: string };

export const ui = $state<{
  tab: Tab;
  settings: boolean;
  placing: Placing | null;
  /** Nummer des abgeschlossenen Kapitels, dessen Haus Home gerade zeigt; null = das laufende Haus. */
  pastChapter: number | null;
  /** Offene Seite des Reisetagebuchs (seit Phase 10): Kapitel und Index des Halts; null = Tagebuch zu. */
  journal: { chapter: number; stop: number } | null;
  /** Was Home vom Boot zeigt: an Deck oder unter Deck. */
  deck: BoatView;
  /** Auftakte, aus denen es schon losging (openingKey) – gilt sofort, auch wenn das Gerät den Merker nicht sichern kann. */
  openingsLeft: string[];
  /** Der Bus (oder das Boot) fährt gerade aus dem Auftakt: Was danach kommt, wartet so lange. */
  departing: boolean;
  /** id des Films, der gerade über der App liegt. Ein fester Wert: Kein Abgleich nimmt ihn mitten im Lauf weg. */
  film: string | null;
  /** Seit dem Öffnen der App kam schon ein Film von selbst; der nächste wartet auf Home. */
  filmOffered: boolean;
  /** Wie `Settings.filmsShown` und `filmsSeen` – gilt sofort, auch wenn das Gerät nicht sichern kann. */
  filmsShown: string[];
  filmsSeen: string[];
  /** Zählt jedes Tippen auf einen Reiter – auch auf den, der schon offen ist: Der Bildschirm beginnt dann wieder oben. */
  visits: number;
}>({
  tab: 'home',
  settings: false,
  placing: null,
  pastChapter: null,
  journal: null,
  deck: 'deck',
  openingsLeft: [],
  departing: false,
  film: null,
  filmOffered: false,
  filmsShown: [],
  filmsSeen: [],
  visits: 0,
});

export function go(tab: Tab): void {
  ui.visits += 1;
  ui.tab = tab;
  ui.settings = false;
  // Ein Wechsel (auch zum selben Reiter) führt zurück ins laufende Haus und schließt das Tagebuch.
  ui.pastChapter = null;
  ui.journal = null;
  if (tab !== 'home') ui.placing = null;
}

/** Wechselt ins Haus und lässt dort die passenden freien Plätze aufleuchten. */
export function startPlacing(placing: Placing): void {
  ui.placing = placing;
  ui.tab = 'home';
  ui.settings = false;
  ui.pastChapter = null;
  ui.journal = null;
}
