// Der Auftakt eines Kapitels: die Szene, mit der es beginnt. Jeder sieht sie einmal auf seinem Gerät. Reine Funktionen
// ohne Svelte, damit Vitest sie prüfen kann. Im Stand steht davon nichts – was gezeigt wurde, merkt sich nur das Gerät.
import type { Chapter, Opening } from '../../shared/content-schema.ts';
import type { HouseView } from '../../shared/model.ts';

/** Merker für einen gesehenen Auftakt: je Haus und Kapitel – ein neues Haus auf demselben Gerät beginnt von vorn. */
export function openingKey(view: Pick<HouseView, 'houseId' | 'chapter'>): string {
  return `${view.houseId}:${view.chapter}`;
}

/**
 * Der Auftakt, der jetzt zu zeigen ist, sonst null: nur der des laufenden Kapitels, nur einmal je Gerät, und nur bis zum
 * ersten Meilenstein (auf einer Reise also am ersten Halt). Wer sein Gerät mitten im Kapitel neu verbindet, soll nicht noch
 * einmal aufbrechen.
 */
export function openingFor(view: Pick<HouseView, 'houseId' | 'chapter' | 'done'>, chapter: Pick<Chapter, 'number' | 'milestones' | 'opening'>, seen: readonly string[]): Opening | null {
  if (!chapter.opening || chapter.number !== view.chapter) return null;
  if (view.done.length >= (chapter.milestones[0] ?? 0)) return null;
  return seen.includes(openingKey(view)) ? null : chapter.opening;
}
