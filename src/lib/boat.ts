// Das Boot, wie Home es zeigt: welche Rumpfteile es gibt, wo sie liegen, wie weit die Baustelle ist – alles aus dem Stand der
// Reise und den Inhalten (shared/boat.ts). Reine Funktionen ohne Svelte, damit Vitest sie prüfen kann.
import { type Boat, BOAT_VIEWS, boatHeight, type BoatView, type Laid, layOut, sizeAt, type Yard, yardAt, type YardStep } from '../../shared/boat.ts';
import { type Chapter, isTrip, type Room, type SvgArt, type TripChapter } from '../../shared/content-schema.ts';
import type { HouseView } from '../../shared/model.ts';
import { atSea, currentLeg, type Leg, legsOf, position, type TripRecord } from './trip.ts';

export type BoatChapter = TripChapter & { boat: Boat };
export const hasBoat = (chapter: Chapter): chapter is BoatChapter => isTrip(chapter) && chapter.boat !== undefined;

const VIEW_NAMES: Record<BoatView, string> = { deck: 'On deck', below: 'Below deck' };

export interface BoatSide {
  /** Alle Rumpfteile dieser Ansicht als ein Raum: So liegt der Schein einer Lampe über der Fuge statt an ihr abzubrechen. */
  room: Room;
  /** Platz-id → Rumpfteil und Platz, wie man sie vorliest. */
  where: Map<string, { room: string; spot: string }>;
  /** Wo es in die andere Ansicht geht. */
  hatch: { x: number; y: number; size: number } | null;
}

export interface BoatScene {
  height: number;
  /** Breite des Boots, in zwei Hälften mitsamt der Lücke dazwischen. */
  width: number;
  /** Breite des Bilds: Im Hafen einer Werft ist rechts vom Boot schon Platz für das, was dort entsteht. */
  world: number;
  /** Ist das Paar auf See, sonst der Halt. */
  sea: boolean;
  leg: Leg | null;
  site: { yard: Yard; step: YardStep } | null;
  sides: Record<BoatView, BoatSide>;
}

const joined = (art: (SvgArt | undefined)[], xs: number[]): string => art.map((a, i) => (a ? `<g transform="translate(${xs[i]} 0)">${a.body}</g>` : '')).join('');

function sideOf(view: BoatView, laid: Laid<Room>[], width: number, height: number, rig: SvgArt | undefined): BoatSide {
  const xs = laid.map(({ x }) => x);
  const viewBox = `0 0 ${width} ${height}`;
  const front = joined(laid.map(({ room }) => room.front), xs);
  const at = laid.find(({ room }) => room.hatch);
  return {
    room: {
      id: view,
      name: VIEW_NAMES[view],
      // Ein Platz behält seine id; nur sein Ort wandert mit dem Rumpfteil, zu dem er gehört.
      spots: laid.flatMap(({ room, x }) => room.spots.map((spot) => ({ ...spot, x: spot.x + x }))),
      art: { viewBox, body: (rig?.body ?? '') + joined(laid.map(({ room }) => room.art), xs) },
      ...(front ? { front: { viewBox, body: front } } : {}),
    },
    where: new Map(laid.flatMap(({ room }) => room.spots.map((spot) => [spot.id, { room: room.name, spot: spot.id.slice(room.id.length + 1).replaceAll('-', ' ') }] as const))),
    hatch: at?.room.hatch ? { ...at.room.hatch, x: at.room.hatch.x + at.x } : null,
  };
}

/** Das Boot bei diesem Stand der Reise: seine Größe, die Baustelle und beide Ansichten. */
export function boatScene(record: TripRecord, chapter: BoatChapter): BoatScene {
  const { boat, rooms } = chapter;
  // Vor der ersten Aufgabe ist es, wie es mit ihr sein wird, und liegt am ersten Halt.
  const now = Math.max(1, position(record));
  const leg = currentLeg(record, chapter) ?? legsOf(chapter)[0] ?? null;
  const sea = atSea(record, chapter);
  const { size, next } = sizeAt(boat, now);
  const site = leg && !record.ended ? yardAt(boat, now, leg) : null;
  const height = boatHeight(rooms);
  const split = site?.step.split ? next : null;
  const laid = { deck: layOut(rooms, 'deck', now, split), below: layOut(rooms, 'below', now, split) };
  const { width } = laid.deck;
  const rigId = site?.step.rig ?? (split === null ? size.rig : null);
  const rig = boat.rigs.find((r) => r.id === rigId)?.art;
  const [deck, below] = BOAT_VIEWS.map((view) => sideOf(view, laid[view].laid, width, height, view === 'deck' ? rig : undefined)) as [BoatSide, BoatSide];
  return { height, width, world: sea || !leg ? width : Math.max(width, layOut(rooms, 'deck', leg.last + 1).width), sea, leg, site, sides: { deck, below } };
}

// ---------------------------------------------------------------- Begegnungen im Hafen

/** Merker für eine gelesene Begegnung: je Haus und Werft – wie bei Postkarten merkt sich das nur das Gerät. */
export const meetingKey = (view: Pick<HouseView, 'houseId'>, chapter: Pick<Chapter, 'number'>, yard: Pick<Yard, 'id'>): string => `${view.houseId}:${chapter.number}:${yard.id}`;

/** Wem das Paar an diesem Halt begegnet ist, sobald die Baustelle begonnen hat – für das Reisetagebuch. */
export function meetingAt(record: TripRecord, chapter: Chapter, leg: Leg): Yard | null {
  if (!hasBoat(chapter)) return null;
  const now = record.ended ? Infinity : position(record);
  return chapter.boat.yards.find(({ steps }) => steps[0]!.from <= now && steps[0]!.from >= leg.first && steps[0]!.from <= leg.last) ?? null;
}

/** Die Begegnung, auf die Home hinweist: nur die am heutigen Halt und nur, solange dieses Gerät sie nicht gelesen hat. */
export function meetingOffer(view: HouseView, chapter: Chapter, seen: readonly string[]): Yard | null {
  const leg = isTrip(chapter) && chapter.number === view.chapter ? currentLeg(view, chapter) : null;
  const yard = leg ? meetingAt(view, chapter, leg) : null;
  return yard && !seen.includes(meetingKey(view, chapter, yard)) ? yard : null;
}
