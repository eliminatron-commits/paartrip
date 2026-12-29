// Das Boot einer Seereise (content/chapter-N/boat.json, boat/, yards/): Es besteht aus Rumpfteilen, die nebeneinander liegen,
// und wächst an bestimmten Häfen um neue. Zwei Ansichten, an Deck und unter Deck, jede ein Bildschirm hoch. Ein Rumpfteil ist
// ein Raum je Ansicht (rooms/<id>.json mit `view`, wahlweise `from`); `rooms` in chapter.json nennt sie von Heck bis Bug.
//
// Was es gerade gibt, folgt allein aus der Nummer der laufenden Aufgabe (positionOf in rules.ts). Stand, Sicht und Aktionen
// wissen nichts von Größen und Baustellen; der Worker kennt nur `from` an Raum und Platz.
import { z } from 'zod';
import { id, sceneText, text, type SvgArt, svgArtSchema, viewBoxOf } from './schema-basics.ts';

export const BOAT_VIEWS = ['deck', 'below'] as const;
export type BoatView = (typeof BOAT_VIEWS)[number];

const from = z.int().min(1);

/** boat.json: ab welcher Aufgabe welches Rigg (boat/rigs/<rig>.svg) steht. Mit jeder Größe kommen Räume dazu (`from`). */
export const boatFileSchema = z.strictObject({ sizes: z.array(z.strictObject({ from, rig: id })).min(1) });

/**
 * Eine Werft (yards/<id>.json): die Begegnung mit dem, der dort baut, und die Baustelle am Steg, die mit jeder Aufgabe weiterkommt.
 * Das Boot bleibt dabei im Hafen am Steg – `lift` hebt es auf Pontons höchstens eine Handbreit aus dem Wasser.
 */
export const yardFileSchema = z.strictObject({
  id,
  /** Kommt mit dem ersten Schritt der Baustelle: `hint` steht auf der Karte auf Home, danach steht alles im Reisetagebuch. */
  meeting: z.strictObject({ hint: text.max(60), title: text.max(40), text: sceneText('Begegnung') }),
  steps: z
    .array(
      z.strictObject({
        from,
        /** Was auf der Tafel am Steg steht, und wo sie hängt (Mitte der Unterkante, in beiden Ansichten gleich). */
        board: z.strictObject({ text: text.max(70), x: z.number(), y: z.number() }),
        lift: z.number().min(0).max(30).optional(),
        /** Das Boot liegt in zwei Teilen da: Zwischen ihnen ist genau der Platz frei, den die nächste Größe braucht. */
        split: z.literal(true).optional(),
        /** Ein anderes Rigg als sonst bei dieser Größe (Segel geborgen, Mast gelegt). */
        rig: id.optional(),
        /** Was auf der Baustelle steht (boat/parts/<part>.svg): Mitte der Unterkante, Breite; `front`: vor dem Boot. */
        parts: z.array(z.strictObject({ part: id, view: z.enum(BOAT_VIEWS), x: z.number(), y: z.number(), width: z.number().positive(), front: z.literal(true).optional() })),
      }),
    )
    .min(1),
});
export type Yard = z.infer<typeof yardFileSchema>;
export type YardStep = Yard['steps'][number];

const drawing = z.strictObject({ id, art: svgArtSchema });
export const boatSchema = boatFileSchema.extend({
  rigs: z.array(drawing),
  parts: z.array(drawing),
  /** Was man unter Deck hinter dem Rumpf sieht (boat/below.svg) – an jedem Halt dasselbe Wasser. */
  below: svgArtSchema,
  yards: z.array(yardFileSchema),
});
export type Boat = z.infer<typeof boatSchema>;

/** Links und rechts des Boots sieht man die Landschaft weiter, im Querformat auf ganzer Breite. */
export const BOAT_MARGIN = 400;
/** Schmaler als eine Bildschirmbreite ist das Boot nie. */
export const MIN_BOAT_WIDTH = 400;

type Section = { id: string; view?: BoatView | undefined; from?: number | undefined; art: SvgArt };

/** Ein Rumpfteil an seinem Platz: `x` ist sein linker Rand im Boot. */
export interface Laid<R extends Section> {
  room: R;
  x: number;
}

const widthOf = (room: Section) => viewBoxOf(room.art)?.width ?? 0;
export const boatHeight = (rooms: readonly Section[]): number => (rooms[0] ? (viewBoxOf(rooms[0].art)?.height ?? 0) : 0);

/** Die Größe, die bei dieser Aufgabe gilt, und ab wann die nächste – null, wenn das Boot nicht mehr wächst. */
export function sizeAt(boat: Pick<Boat, 'sizes'>, position: number): { size: Boat['sizes'][number]; next: number | null } {
  const index = Math.max(0, boat.sizes.findLastIndex((size) => size.from <= position));
  return { size: boat.sizes[index]!, next: boat.sizes[index + 1]?.from ?? null };
}

/**
 * Die Rumpfteile einer Ansicht bei dieser Aufgabe, von Heck bis Bug aneinandergelegt. Mit `room` für die nächste Größe
 * (`splitFor`: deren Beginn) bleibt dort, wo ihre neuen Teile hinkommen, eine Lücke: das Boot in zwei Hälften.
 */
export function layOut<R extends Section>(rooms: readonly R[], view: BoatView, position: number, splitFor: number | null = null): { laid: Laid<R>[]; width: number } {
  let x = 0;
  const laid: Laid<R>[] = [];
  for (const room of rooms) {
    if (room.view !== view) continue;
    const opens = room.from ?? 1;
    if (opens > Math.max(position, splitFor ?? 0)) continue;
    if (opens <= position) laid.push({ room, x });
    x += widthOf(room);
  }
  return { laid, width: x };
}

/** Der Bauschritt, der bei dieser Aufgabe zu sehen ist: der letzte begonnene, bis die Aufgaben des Hafens (`last`) vorbei sind. */
export function yardAt(boat: Pick<Boat, 'yards'>, position: number, leg: { first: number; last: number }): { yard: Yard; step: YardStep } | null {
  for (const yard of boat.yards) {
    const step = yard.steps.findLast((s) => s.from <= position);
    if (step && step.from >= leg.first && step.from <= leg.last) return { yard, step };
  }
  return null;
}

// ---------------------------------------------------------------- Prüfung

interface Ship {
  boat: Boat;
  rooms: readonly (Section & { spots: readonly { id: string; from?: number | undefined }[]; hatch?: unknown })[];
  /** Je Halt seine erste und letzte Aufgabe und wie viele Aufgaben das Paar dort zuerst noch auf See ist. */
  legs: readonly { first: number; last: number }[];
  crossing: number;
}

const duplicates = (values: string[]) => [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];

/** Passt das Boot in sich zusammen, und liegt jede Baustelle in ihrem Hafen? Liefert Probleme (leer = in Ordnung). */
export function checkBoat({ boat, rooms, legs, crossing }: Ship): string[] {
  const problems: string[] = [];
  const height = boatHeight(rooms);
  const starts = boat.sizes.map((size) => size.from);
  if (starts[0] !== 1) problems.push('Boot: die erste Größe beginnt nicht mit Aufgabe 1');
  if (starts.some((start, i) => i > 0 && start <= starts[i - 1]!)) problems.push('Boot: sizes nicht aufsteigend');

  for (const room of rooms) {
    const box = viewBoxOf(room.art);
    if (!room.view) problems.push(`Raum "${room.id}": auf dem Boot braucht jeder Raum eine Ansicht (view: deck oder below)`);
    if (!box || box.x !== 0 || box.y !== 0 || box.height !== height) problems.push(`Raum "${room.id}" braucht die viewBox 0 0 <Breite> ${height} – alle Rumpfteile sind gleich hoch`);
    if (room.from !== undefined && !starts.includes(room.from)) problems.push(`Raum "${room.id}" kommt mit Aufgabe ${room.from} dazu, dort beginnt keine Größe des Boots`);
    for (const spot of room.spots) {
      if (spot.from !== undefined && !starts.includes(spot.from)) problems.push(`Platz "${spot.id}" kommt mit Aufgabe ${spot.from} dazu, dort beginnt keine Größe des Boots`);
    }
  }
  for (const view of BOAT_VIEWS) {
    // Vom ersten Tag an führt die Luke in die andere Ansicht.
    if (!rooms.some((room) => room.view === view && (room.from ?? 1) === 1 && room.hatch !== undefined)) problems.push(`Boot: in der Ansicht "${view}" fehlt eine Luke (hatch) in einem Raum der ersten Größe`);
  }
  for (const what of ['rigs', 'parts', 'yards'] as const) for (const dup of duplicates(boat[what].map((x) => x.id))) problems.push(`Boot: "${dup}" doppelt in ${what}`);

  const rigFits = (rig: string, width: number, where: string) => {
    const art = boat.rigs.find((r) => r.id === rig)?.art;
    if (!art) problems.push(`${where}: das Rigg boat/rigs/${rig}.svg fehlt`);
    else if (art.viewBox !== `0 0 ${width} ${height}`) problems.push(`${where}: das Rigg "${rig}" braucht die viewBox 0 0 ${width} ${height}`);
  };
  let before = 0;
  for (const { from: start, rig } of boat.sizes) {
    const where = `Boot ab Aufgabe ${start}`;
    const [deck, below] = BOAT_VIEWS.map((view) => layOut(rooms, view, start).width) as [number, number];
    if (deck !== below) problems.push(`${where}: an Deck ${deck} breit, unter Deck ${below}`);
    if (deck < MIN_BOAT_WIDTH) problems.push(`${where}: schmaler als ${MIN_BOAT_WIDTH}`);
    if (deck <= before) problems.push(`${where}: das Boot wird nicht größer`);
    before = deck;
    rigFits(rig, deck, where);
    // Mit der letzten Aufgabe eines Hafens legt es ab: Die neue Größe beginnt mit dem nächsten Halt.
    if (start > 1 && !legs.some((leg) => leg.first === start)) problems.push(`${where}: dort beginnt kein Halt`);
  }

  for (const yard of boat.yards) {
    const where = `Werft "${yard.id}"`;
    const first = yard.steps[0]!.from;
    const leg = legs.find((l) => first >= l.first && first <= l.last);
    if (!leg) {
      problems.push(`${where}: zu Aufgabe ${first} gehört kein Halt`);
      continue;
    }
    const next = boat.sizes.find((size) => size.from === leg.last + 1)?.from;
    if (first < leg.first + crossing) problems.push(`${where}: bei Aufgabe ${first} ist das Boot noch auf See`);
    if (yard.steps.some((step, i) => i > 0 && step.from <= yard.steps[i - 1]!.from) || yard.steps.at(-1)!.from > leg.last) problems.push(`${where}: die Schritte liegen nicht der Reihe nach an diesem Halt (Aufgaben ${leg.first}–${leg.last})`);
    if (next === undefined) problems.push(`${where}: nach Aufgabe ${leg.last} beginnt keine neue Größe des Boots`);
    if (boat.yards.some((other) => other !== yard && other.steps[0]!.from >= leg.first && other.steps[0]!.from <= leg.last)) problems.push(`${where}: an diesem Halt liegt noch eine Werft`);
    const world = layOut(rooms, 'deck', next ?? leg.last).width;
    for (const step of yard.steps) {
      const at = `${where}, Aufgabe ${step.from}`;
      if (step.rig !== undefined) rigFits(step.rig, layOut(rooms, 'deck', step.from, step.split ? (next ?? null) : null).width, at);
      if (!within(step.board, world, height)) problems.push(`${at}: die Tafel hängt außerhalb des Bilds`);
      for (const part of step.parts) {
        if (!boat.parts.some((p) => p.id === part.part)) problems.push(`${at}: boat/parts/${part.part}.svg fehlt`);
        if (!within(part, world, height)) problems.push(`${at}: "${part.part}" liegt außerhalb des Bilds`);
      }
    }
  }
  return problems;
}

const within = ({ x, y }: { x: number; y: number }, width: number, height: number) => x >= 0 && x <= width && y >= 0 && y <= height;
