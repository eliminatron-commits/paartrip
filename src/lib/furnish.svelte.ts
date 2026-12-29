// Einrichten: welche Stücke stehen, welche Plätze gerade leuchten, welches Stück angetippt ist. Gemeinsam für Haus und Bus
// (House.svelte) und das Boot (Boat.svelte) – die Plätze nennen immer die Spielregeln.
import type { Chapter, Piece } from '../../shared/content-schema.ts';
import type { HouseView } from '../../shared/model.ts';
import { moveSpotsFor, placeSpotsFor } from '../../shared/rules.ts';
import { playSound } from './audio.ts';
import { pieceMap } from './house.ts';
import { dispatch } from './session.svelte.ts';
import { ui } from './ui.svelte.ts';

/** Was in diesem Kapitel gebaut ist: bei einem abgeschlossenen Kapitel ohne Bauzüge (`buildTurns: []`) und ohne laufende Aufgabe. */
export type Built = Pick<HouseView, 'done' | 'placements' | 'milestones' | 'buildTurns'> & { task?: HouseView['task'] };

export function furnishing(source: () => { built: Built; chapter: Chapter; readonly: boolean }) {
  const built = $derived(source().built);
  const chapter = $derived(source().chapter);
  const readonly = $derived(source().readonly);
  const pieces = $derived(pieceMap(chapter));
  const placed = $derived(new Map<string, Piece>(built.placements.flatMap((p) => (pieces.has(p.pieceId) ? [[p.spotId, pieces.get(p.pieceId)!] as const] : []))));
  const placing = $derived(!readonly && ui.placing ? (pieces.get(ui.placing.pieceId) ?? null) : null);
  // Welche Plätze leuchten, sagen die Spielregeln: Ein ausstehendes Dekostück behält seinen Platz, beim Umstellen
  // auch der offene Bauzug.
  const targets = $derived.by(() => {
    if (!placing || !ui.placing) return new Set<string>();
    const spots = ui.placing.kind === 'turn' ? placeSpotsFor(placing, built, chapter) : moveSpotsFor(placing, built, chapter);
    return new Set(spots.map((spot) => spot.id));
  });
  let selectedId = $state<string | null>(null);
  // Nur was noch im Haus steht, kann ausgewählt sein.
  const selected = $derived(selectedId !== null && built.placements.some((p) => p.pieceId === selectedId) ? (pieces.get(selectedId) ?? null) : null);

  return {
    /** Platz-id → Stück, das dort steht. */
    get placed() {
      return placed;
    },
    /** Das Stück, das gerade einen Platz sucht. */
    get placing() {
      return placing;
    },
    get targets() {
      return targets;
    },
    get selected() {
      return selected;
    },
    /** Tippt ein Stück an; noch einmal getippt ist es wieder abgewählt. */
    pick(id: string | null): void {
      selectedId = selectedId === id ? null : id;
    },
    async place(spotId: string): Promise<void> {
      const intent = ui.placing;
      if (!intent) return;
      ui.placing = null;
      selectedId = null;
      playSound('place');
      await dispatch(intent.kind === 'turn' ? { type: 'build.place', turn: intent.turn, spotId } : { type: 'piece.move', pieceId: intent.pieceId, spotId });
    },
  };
}
export type Furnishing = ReturnType<typeof furnishing>;
