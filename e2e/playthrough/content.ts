// Was der Durchlauf aus den echten Inhalten (generated/content.json) ableitet: das letzte Kapitel – die Reise –, seine
// Halte, Meilensteine, Gutscheine und Dekostücke. Nichts davon steht im Test; ändern sich die Inhalte, ändert sich der Lauf.
import { readFileSync } from 'node:fs';
import { type Chapter, type Content, type FixedCoupon, isTrip, type Piece, type Stop, type Task, type TripChapter } from '../../shared/content-schema.ts';

const content = JSON.parse(readFileSync('generated/content.json', 'utf8')) as Content;
const last = content.chapters.at(-1);
if (!last || !isTrip(last)) throw new Error('Das letzte Kapitel der Inhalte ist keine Reise');

/** Das Kapitel, das der Durchlauf spielt. */
export const trip: TripChapter = last;
/** Die Kapitel davor: Sie schließt der Test über die Hilfsroute ab. */
export const earlier: Chapter[] = content.chapters.slice(0, -1);
export const taskCount = trip.taskOrder.length;
/** Jede `every`-te Aufgabe bringt einen Bauzug. */
export const every = trip.build.every ?? 1;
export const turnCount = Math.floor(taskCount / every);

/** Ein Halt mit den Nummern seiner Aufgaben (ab 1); `last` ist sein Meilenstein. */
export interface Leg {
  index: number;
  stop: Stop;
  first: number;
  last: number;
}
export const legs: Leg[] = trip.route.stops.map((stop, index) => ({ index, stop, first: (trip.milestones[index - 1] ?? 0) + 1, last: trip.milestones[index]! }));

/** Die Aufgabe Nummer `n` (ab 1). */
export function taskAt(n: number): Task {
  const task = trip.tasks.find((t) => t.id === trip.taskOrder[n - 1]);
  if (!task) throw new Error(`Aufgabe ${n} fehlt`);
  return task;
}

/** Der Halt, zu dem die Aufgabe `n` gehört. */
export const legOf = (n: number): Leg => legs.find((leg) => n >= leg.first && n <= leg.last)!;

/** Der feste Gutschein an diesem Meilenstein, falls es einen gibt. */
export const couponAt = (milestone: number): FixedCoupon | undefined => trip.coupons.find((c) => c.milestone === milestone);
/** Das Dekostück dieses Meilensteins, falls es eines gibt (es liegt nur, wenn dort kein geheimer Gutschein wartet). */
export const decoAt = (milestone: number): Piece | undefined => trip.pieces.find((p) => p.milestone === milestone);
export const decorations: Piece[] = trip.pieces.filter((p) => p.milestone !== undefined);

/** Plätze des Busses samt Art. */
export const spots = trip.rooms.flatMap((room) => room.spots);
export const kindOfSpot = (spotId: string): string | undefined => spots.find((s) => s.id === spotId)?.kind;
