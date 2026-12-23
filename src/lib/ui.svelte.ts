// Zustand der Oberfläche, der nicht zum Spielstand gehört: welcher Bildschirm offen ist und ob gerade
// ein Stück auf seinen Platz wartet. Geht beim Schließen der App verloren – das ist gewollt.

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
  /** Auftakte, aus denen es schon losging (openingKey) – gilt sofort, auch wenn das Gerät den Merker nicht sichern kann. */
  openingsLeft: string[];
  /** Der Film, der gerade über der App liegt (src/film/films.ts). Ein fester Wert: Kein Abgleich nimmt ihn mitten im Lauf weg. */
  film: string | null;
  /** Zählt jedes Tippen auf einen Reiter – auch auf den, der schon offen ist: Der Bildschirm beginnt dann wieder oben. */
  visits: number;
}>({ tab: 'home', settings: false, placing: null, pastChapter: null, journal: null, openingsLeft: [], film: null, visits: 0 });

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
