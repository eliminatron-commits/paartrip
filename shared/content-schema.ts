// Schema der Inhaltsdateien unter content/. Einzige Quelle für die Inhalts-Typen:
// scripts/build-content.ts prüft damit jede Datei und baut generated/content.json,
// App und Worker lesen nur dieses geprüfte Bündel.
//
// Diese Datei läuft auch direkt in Node (ohne Bundler): keine relativen Importe ohne .ts-Endung.
import { z } from 'zod';
import { BOAT_MARGIN, BOAT_VIEWS, boatHeight, boatSchema, checkBoat, layOut } from './boat.ts';
import { filmFileSchema, type FilmScript } from './film-script.ts';
import { RANK_ITEMS } from './knowme.ts';
import * as blindMaze from './puzzles/blind-maze.ts';
import * as describeArrange from './puzzles/describe-arrange.ts';
import { PUZZLE_KINDS, type PuzzleKind } from './puzzles/kinds.ts';
import * as mapLegend from './puzzles/map-legend.ts';
import * as sequence from './puzzles/sequence.ts';
import * as splitCode from './puzzles/split-code.ts';
import * as spotDifference from './puzzles/spot-difference.ts';
import { GLYPHS } from './puzzles/tiles.ts';
import { id, sceneText, text, type SvgArt, svgArtSchema, viewBoxOf, wordCount } from './schema-basics.ts';

export { filmFileSchema, type FilmScript, PUZZLE_KINDS, type PuzzleKind, type SvgArt, svgArtSchema, viewBoxOf };
export { type Boat, boatFileSchema, type BoatView, type Yard, yardFileSchema } from './boat.ts';

/** a legt das Haus an, b tritt bei. */
const slot = z.enum(['a', 'b']);

// ---------------------------------------------------------------- Aufgaben

// Rätseldaten je Art. Die Form steht hier; ob die Daten in sich stimmen und sich nur zu zweit lösen lassen,
// prüft die Logik der Art (shared/puzzles/) – ihre Befunde brechen den Bau genauso ab wie ein Formfehler.
function checked<S extends z.ZodType>(schema: S, validate: (data: z.output<S>) => string[]) {
  return schema.superRefine((data, ctx) => {
    for (const message of validate(data)) ctx.addIssue({ code: 'custom', message });
  });
}

const glyph = z.enum(GLYPHS);
/** Raster aus Zeichen, eine Zeile je Reihe, höchstens `width` breit. */
const charGrid = (width: number) => z.array(z.string().min(4).max(width)).min(4).max(9);
const gridSide = z.int().min(2).max(5);

const puzzleData = {
  'map-legend': checked(
    z.strictObject({
      // Verstecke werden angetippt: Bei mehr als 6 Spalten wären die Felder auf einem schmalen iPhone (375 px) kleiner als 44 px.
      plan: charGrid(6),
      landmarks: z.array(z.strictObject({ key: z.string().regex(/^[a-z]$/), glyph, name: text })).min(3),
      clues: z.array(text).min(2).max(5),
      treasures: z.array(z.string().regex(/^[1-9]$/)).min(2).max(5),
    }),
    mapLegend.validate,
  ),
  'split-code': checked(
    z.strictObject({
      row: z.array(glyph).min(4).max(8),
      code: z
        .array(
          z.discriminatedUnion('pick', [
            z.strictObject({ pick: z.literal('place'), n: z.int().min(1) }),
            z.strictObject({ pick: z.literal('from-end'), n: z.int().min(1) }),
            z.strictObject({ pick: z.literal('left-of'), of: glyph }),
            z.strictObject({ pick: z.literal('right-of'), of: glyph }),
            z.strictObject({ pick: z.literal('between'), a: glyph, b: glyph }),
          ]),
        )
        .min(3)
        .max(6),
    }),
    splitCode.validate,
  ),
  'describe-arrange': checked(
    z.strictObject({
      cols: gridSide,
      rows: gridSide,
      tiles: z.array(glyph).min(3).max(12),
      target: z.array(z.union([z.int().min(0), z.null()])),
    }),
    describeArrange.validate,
  ),
  'spot-difference': checked(
    z.strictObject({
      cols: gridSide,
      rows: gridSide,
      scene: z.array(z.union([glyph, z.null()])),
      changes: z.array(z.strictObject({ cell: z.int().min(0), glyph: z.union([glyph, z.null()]) })),
    }),
    spotDifference.validate,
  ),
  sequence: checked(z.strictObject({ steps: z.array(text).min(5).max(7), hints: z.array(text).min(2).max(6) }), sequence.validate),
  // Das Labyrinth wird nur angesehen, gesteuert wird über eigene Knöpfe: Hier dürfen es 8 Spalten sein.
  'blind-maze': checked(z.strictObject({ maze: charGrid(8) }), blindMaze.validate),
} satisfies Record<PuzzleKind, z.ZodType>;

// Gemeinsame Felder aller Rätsel. `lead` übernimmt Rolle 1 der Rätselart, der andere Rolle 2
// (welche Rolle was sieht und wer die Lösung eingibt: shared/puzzles/kinds.ts).
// Variante 2 tauscht die Rollen und ist schwerer.
const puzzleOf = <K extends PuzzleKind>(kind: K) =>
  z.strictObject({
    id,
    type: z.literal('puzzle'),
    variant: z.union([z.literal(1), z.literal(2)]),
    title: text,
    lead: slot,
    kind: z.literal(kind),
    data: puzzleData[kind],
  });

const puzzleTask = z.discriminatedUnion('kind', [
  puzzleOf('map-legend'),
  puzzleOf('split-code'),
  puzzleOf('describe-arrange'),
  puzzleOf('spot-difference'),
  puzzleOf('sequence'),
  puzzleOf('blind-maze'),
]);

const knowMeTask = z.strictObject({
  id,
  type: z.literal('knowme'),
  /** Jeder beantwortet die Frage für sich und tippt die Antwort des anderen. */
  question: text,
  // Antwortarten und wann ein Tipp zählt: shared/knowme.ts.
  answer: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('choice'), options: z.array(text).min(2).max(6) }),
    z.strictObject({ kind: z.literal('text'), maxLength: z.int().min(10).max(120) }),
    // Die Frage ist der Satzanfang ("The perfect Sunday starts with …").
    z.strictObject({ kind: z.literal('sentence'), maxLength: z.int().min(10).max(120) }),
    z.strictObject({ kind: z.literal('who') }),
    // Beschriftung der Enden 1 und 10.
    z.strictObject({ kind: z.literal('scale'), low: text, high: text }),
    z.strictObject({
      kind: z.literal('rank'),
      items: z
        .array(text)
        .length(RANK_ITEMS)
        .refine((items) => new Set(items).size === items.length, 'Die Dinge einer Rangliste müssen verschieden sein'),
    }),
  ]),
});

const realLifeTask = z.strictObject({
  id,
  type: z.literal('reallife'),
  title: text,
  text,
  /** Wer die Aufgabe ausführt; der jeweils andere bestätigt den Erhalt. */
  doer: z.enum(['a', 'b', 'both']),
});

// Notiz oder Foto (seit Phase 9): Wer beiträgt (doer), schickt ein Foto mit optionaler Bildunterschrift bzw. eine
// Notiz. Bei "both" sieht jeder den Beitrag des anderen, wenn beide abgeschickt haben; sonst sieht ihn der andere
// nach dem Abschicken. Längen: shared/limits.ts; was eine gültige Abgabe ist: shared/share.ts.
const shareTask = z.strictObject({
  id,
  type: z.literal('share'),
  kind: z.enum(['photo', 'note']),
  title: text,
  /** Was fotografiert bzw. geschrieben werden soll. */
  prompt: text,
  doer: z.enum(['a', 'b', 'both']),
});

export const taskSchema = z.union([puzzleTask, knowMeTask, realLifeTask, shareTask]);
export type Task = z.infer<typeof taskSchema>;
export type PuzzleTask = Extract<Task, { type: 'puzzle' }>;
export type KnowMeTask = Extract<Task, { type: 'knowme' }>;
export type RealLifeTask = Extract<Task, { type: 'reallife' }>;
export type ShareTask = Extract<Task, { type: 'share' }>;

// ---------------------------------------------------------------- Haus und Katalog

/** Ab welcher Aufgabe es das gibt; ohne Angabe von Anfang an (nur auf einem Boot, das unterwegs wächst: shared/boat.ts). */
const from = z.int().min(1).optional();

const spot = z.strictObject({
  id,
  /** Frei benannte Platzart (z. B. floor, wall, surface, ground); ein Stück passt, wenn sie in dessen `fits` steht. */
  kind: id,
  /** Position im Koordinatensystem der Raum-SVG: Mitte der Unterkante des Stücks, das hier steht oder hängt. */
  x: z.number(),
  y: z.number(),
  /** Kantenlänge des Felds, in das ein Stück gezeichnet wird (seine SVG füllt ein Quadrat dieser Größe). */
  size: z.number().positive(),
  from,
});

export const roomFileSchema = z.strictObject({
  id,
  name: text,
  /** Draußen: Der Raum steht für sich, unterhalb des Hauses (z. B. der Garten). */
  outdoor: z.boolean().optional(),
  /** Nur auf einem Boot: In welcher Ansicht dieses Rumpfteil liegt, und ab wann es eingebaut ist. */
  view: z.enum(BOAT_VIEWS).optional(),
  from,
  /** Nur auf einem Boot: Hier geht es in die andere Ansicht (Mitte der Unterkante, Kantenlänge). */
  hatch: z.strictObject({ x: z.number(), y: z.number(), size: z.number().positive() }).optional(),
  spots: z.array(spot).min(1),
});
/**
 * `art` ist die Zeichnung hinter den Stücken (rooms/<id>.svg). `front` (rooms/<id>.front.svg) liegt über ihnen:
 * Licht, Halbdunkel in den Ecken, was vorn im Raum hängt oder steht. Beide teilen sich die viewBox.
 */
export const roomSchema = roomFileSchema.extend({ art: svgArtSchema, front: svgArtSchema.optional() });
export type Room = z.infer<typeof roomSchema>;

export const pieceFileSchema = z.strictObject({
  id,
  name: text,
  /** Vietnamesischer Zweitname mit Diakritika; muss in vi-terms.json stehen. */
  nameVi: text.optional(),
  fits: z.array(id).min(1),
  /** Gesetzt: besonderes Dekostück im Geschenk dieses Meilensteins, nicht im normalen Angebot. */
  milestone: z.int().positive().optional(),
});
export const pieceSchema = pieceFileSchema.extend({ art: svgArtSchema });
export type Piece = z.infer<typeof pieceSchema>;

// ---------------------------------------------------------------- Geschichte und Gutscheine

export const storySceneSchema = z.strictObject({
  id,
  milestone: z.int().positive(),
  title: text,
  text: sceneText('Story-Szene'),
});
export type StoryScene = z.infer<typeof storySceneSchema>;

/** Feste Gutscheine: Inhalt bis zum Meilenstein verhüllt. */
export const fixedCouponSchema = z
  .strictObject({ id, milestone: z.int().positive(), from: slot, to: slot, text })
  .refine((c) => c.from !== c.to, 'from und to müssen verschieden sein');
export const couponsFileSchema = z.array(fixedCouponSchema);
export type FixedCoupon = z.infer<typeof fixedCouponSchema>;

// ---------------------------------------------------------------- Reise (seit Phase 10)

/**
 * Maße einer Reise. Die Bus-Räume liegen ohne Fugen übereinander und sind alle gleich breit: W, mindestens
 * `minBusWidth` (400 = eine Bildschirmbreite wie ein Hausraum; ein breiterer Bus lässt sich in der App seitlich
 * wischen). Hinter ihnen liegt die Landschaft des Halts mit der viewBox `0 0 W + 2·busLeft H` (H = Summe der
 * Raumhöhen), der Bus steht darin bei x busLeft … busLeft + W – links und rechts davon sieht man sie im Querformat.
 * Karten sind `mapWidth` breit und stehen in der App untereinander, je so breit wie die Karte – bei 375 px Bildschirm
 * 335 px (2 · 20 px Rand), 44 px Tippfläche sind dort 52,6 Einheiten. Deshalb liegen Halte mindestens `minStopGap`
 * auseinander (ihre runden Tippflächen überdecken sich nicht) und `mapMargin` innerhalb des Rands (keine wird
 * abgeschnitten).
 */
export const TRIP = { minBusWidth: 400, busLeft: 400, mapWidth: 400, minStopGap: 53, mapMargin: 27, postcardRatio: 3 / 2 } as const;

/** Breite und Höhe des Busses einer Reise aus den viewBoxen seiner Räume (Breite des ersten Raums, Höhe aller zusammen). */
export function busSize(rooms: Pick<Room, 'art'>[]): { width: number; height: number } {
  const boxes = rooms.map((room) => viewBoxOf(room.art));
  return { width: boxes[0]?.width ?? TRIP.minBusWidth, height: boxes.reduce((sum, box) => sum + (box?.height ?? 0), 0) };
}

const point = z.strictObject({ x: z.number(), y: z.number() });

/**
 * Eine gemalte Karte der Route (maps/<id>.json und .svg), von oben nach unten in der Reihenfolge von route.json.
 * Ein Meeresband zwischen zwei Karten trägt das Schiff (`ferry`, Zeichnung maps/<id>.ferry.svg, viewBox 0 0 100 100):
 * Es liegt bis zur Überfahrt bei `from`, danach bei `to` (Mitte der Unterkante, Kantenlänge `size`).
 */
export const mapFileSchema = z.strictObject({
  id,
  name: text,
  ferry: z.strictObject({ from: point, to: point, size: z.number().positive() }).optional(),
});
export const mapSchema = mapFileSchema.extend({ art: svgArtSchema, ferryArt: svgArtSchema.optional() });
export type TripMap = z.infer<typeof mapSchema>;

/**
 * Ein Halt der Reise (stops/<id>.json). Die gleichnamige .svg ist die Landschaft hinter dem Bus; die Postkarte des
 * Halts zeigt einen Ausschnitt davon (`postcard.crop`, 3:2). Namen schreibt die App, nicht die Zeichnung.
 */
export const stopFileSchema = z.strictObject({
  id,
  /** Name auf Karte, Postkarte und im Tagebuch ("Kyoto"). */
  name: text,
  nameVi: text.optional(),
  /** Der Name mitten im Satz, wenn er dort anders lautet: "A postcard from the Alps". Ohne ihn gilt `name`. */
  nameInText: text.optional(),
  /** Land oder Gegend ("Japan", "Lake Garda & Tuscany"). */
  region: text,
  /** Karte, auf der der Halt liegt, und sein Punkt darin. */
  map: id,
  x: z.number(),
  y: z.number(),
  /** Wo der Name neben dem Punkt steht. */
  label: z.enum(['above', 'below', 'left', 'right']),
  postcard: z.strictObject({
    crop: z.strictObject({ x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive() }),
    text: text.refine((s) => wordCount(s) >= 15 && wordCount(s) <= 45, 'Postkarte braucht 15–45 Wörter'),
  }),
  /** Das Ziel der Reise: Auf der Karte brennt dort von Anfang an ein kleines Licht. */
  light: z.literal(true).optional(),
  /**
   * Nur bei einem Halt, der zur Wahl steht: Wird er gewählt, gelten diese Texte statt derer in tasks/ und story/ (je Aufgabe
   * nur Texte – Art und Zahl der Antworten bleiben gleich, denn der Worker kennt die Wahl nicht).
   */
  instead: z
    .strictObject({
      scene: z.strictObject({ title: text, text: sceneText('Story-Szene') }).optional(),
      tasks: z.record(id, z.strictObject({ question: text.optional(), title: text.optional(), text: text.optional(), prompt: text.optional() })).optional(),
    })
    .optional(),
});
/** `front` (stops/<id>.front.svg, nur mit Boot) liegt vor dem Rumpf: das Wasser, in dem er liegt. */
export const stopSchema = stopFileSchema.extend({ art: svgArtSchema, front: svgArtSchema.optional() });
export type Stop = z.infer<typeof stopSchema>;

const place = z.strictObject({ name: text, map: id, x: z.number(), y: z.number(), label: stopFileSchema.shape.label });
const way = z.strictObject({ from: id, to: id, via: z.array(z.tuple([z.number(), z.number()])).min(1) });
const crossing = z.strictObject({ tasks: z.int().min(1).max(3) });

/** Der Anfang der Route in `ways`: der Hafen, von dem es losgeht (`start`). */
export const START = 'start';

/**
 * route.json: Karten von oben nach unten, Halte in Reiseordnung – einer je Meilenstein. Nur auf einer Seereise dazu:
 * - ein Halt zur Wahl (`fork`): `stops` nennt beide Inseln in der Reihenfolge der zwei Antworten der Frage `fork`; sind sich
 *   beide nicht einig und hat nicht genau einer richtig getippt, entscheidet `captain` (src/lib/trip.ts, `settle`)
 * - `start`: der Hafen, von dem es losgeht, ein Punkt vor dem ersten Halt
 * - `ways`: Wegpunkte zwischen zwei Halten, damit die Linie nicht über Land läuft
 * - `crossing`: So viele Aufgaben ist das Paar am Anfang jedes Halts noch auf See (Zeichnungen crossing.svg, crossing.front.svg)
 */
export const routeFileSchema = z.strictObject({
  maps: z.array(id).min(1),
  stops: z.array(z.union([id, z.strictObject({ fork: id, captain: slot, stops: z.tuple([id, id]) })])).min(1),
  start: place.optional(),
  ways: z.array(way).min(1).optional(),
  crossing: crossing.optional(),
});
export const routeSchema = z.strictObject({
  maps: z.array(mapSchema).min(1),
  /** Bei einem Halt zur Wahl steht hier die Insel der ersten Antwort, bis die Wahl gefallen ist. */
  stops: z.array(stopSchema).min(1),
  /** Die Wahlen: `at` ist der Index in `stops`, `other` die Insel der zweiten Antwort. */
  forks: z.array(z.strictObject({ at: z.int().min(1), question: id, captain: slot, other: stopSchema })).min(1).optional(),
  start: place.optional(),
  ways: z.array(way).min(1).optional(),
  crossing: crossing.extend({ art: svgArtSchema, front: svgArtSchema.optional() }).optional(),
});
export type Fork = NonNullable<z.infer<typeof routeSchema>['forks']>[number];
/** Eine gefallene Wahl. Nie in den Inhalten: Die App trägt sie ein, wenn beide geantwortet haben (src/lib/trip.ts, `routeFor`). */
export interface Settled {
  at: number;
  question: string;
  missed: Stop;
  /** Wer entschieden hat: beide gleich, wer richtig getippt hat, oder der Kapitän dieser Wahl. */
  by: 'both' | 'guess' | 'captain';
  helm: 'a' | 'b' | null;
}
export type Route = z.infer<typeof routeSchema> & { settled?: Settled[] };

// ---------------------------------------------------------------- Auftakt

/**
 * Der Auftakt eines Kapitels (opening.json), den jeder beim ersten Öffnen einmal sieht: ein paar Sätze, dazu zwei
 * Zeichnungen mit derselben viewBox. opening.svg ist die Szene, oben durchsichtig (dort steht der Text im Abendhimmel
 * der App); opening.front.svg liegt darüber und zeigt, was beim Aufbruch losfährt. Gibt es nicht in jedem Kapitel.
 */
export const openingFileSchema = z.strictObject({
  text: text.refine((s) => wordCount(s) >= 30 && wordCount(s) <= 75, 'Auftakt braucht 30–75 Wörter'),
  /** Was auf dem Knopf steht, mit dem es losgeht; ohne Angabe "Let's go". */
  button: text.max(24).optional(),
});
export const openingSchema = openingFileSchema.extend({ art: svgArtSchema, front: svgArtSchema });
export type Opening = z.infer<typeof openingSchema>;

// ---------------------------------------------------------------- Kapitel

export const chapterFileSchema = z.strictObject({
  number: z.int().positive(),
  /**
   * Was das Paar in diesem Kapitel einrichtet: ein Haus oder – unterwegs – den Campingbus. Die Regeln sind
   * dieselben (Räume mit Plätzen, Stücke, Bauzüge); die Art bestimmt nur die Darstellung.
   */
  kind: z.enum(['house', 'trip']),
  title: text,
  titleVi: text,
  /** Raum-ids in Anzeigereihenfolge von oben nach unten. */
  rooms: z.array(id).min(1),
  /** Aufgaben-ids in fester Reihenfolge. */
  taskOrder: z.array(id).min(1),
  /** Meilensteine: Anzahl erledigter Aufgaben, aufsteigend. */
  milestones: z.array(z.int().positive()).min(1),
  /**
   * Bauzug: einer wählt aus `offerSize` Stücken, der andere platziert; die Rollen wechseln je Zug. Einen Zug bringt
   * jede `every`-te erledigte Aufgabe (ohne Angabe jede).
   */
  build: z.strictObject({ offerSize: z.int().min(2).max(5), firstChooser: slot, every: z.int().min(1).max(5).optional() }),
});

export const chapterSchema = chapterFileSchema.omit({ rooms: true }).extend({
  rooms: z.array(roomSchema),
  /** In der Reihenfolge von taskOrder. */
  tasks: z.array(taskSchema),
  story: z.array(storySceneSchema),
  pieces: z.array(pieceSchema),
  coupons: z.array(fixedCouponSchema),
  /** Was über dem Haus steht (roof.svg): das Dach und was am Himmel zu sehen ist. Durchsichtig, wo der Himmel der App durchscheint. */
  roof: svgArtSchema.optional(),
  /** Die Szene, mit der das Kapitel beginnt (opening.json und seine beiden Zeichnungen). */
  opening: openingSchema.optional(),
  /** Nur bei einer Reise (route.json, maps/, stops/): Karten und Halte. */
  route: routeSchema.optional(),
  /** Nur bei einer Reise (films/): kurze Filme, die an einem Halt oder vor einer Szene laufen. */
  films: z.array(filmFileSchema).min(1).optional(),
  /** Nur bei einer Reise (boat.json, boat/, yards/): Das Paar fährt mit einem Boot, das unterwegs wächst. Ohne es ist es der Campingbus. */
  boat: boatSchema.optional(),
});
export type Chapter = z.infer<typeof chapterSchema>;
export type TripChapter = Chapter & { kind: 'trip'; route: Route };

export function isTrip(chapter: Chapter): chapter is TripChapter {
  return chapter.kind === 'trip' && chapter.route !== undefined;
}

/** Halt i umfasst die Aufgaben nach Meilenstein i − 1 bis einschließlich Meilenstein i. */
export function legSpans(milestones: readonly number[]): { first: number; last: number }[] {
  return milestones.map((last, i) => ({ first: (milestones[i - 1] ?? 0) + 1, last }));
}


// ---------------------------------------------------------------- Vietnamesische Begriffe

export const viTermsFileSchema = z.array(
  z.strictObject({
    term: text,
    /** Englische Bedeutung. */
    meaning: text,
    /** Fundstellen, damit ein Begriff korrigiert werden kann, ohne die Aufgaben zu lesen. */
    where: z.array(text).min(1),
  }),
);
export type ViTerm = z.infer<typeof viTermsFileSchema>[number];

export const contentSchema = z.strictObject({ chapters: z.array(chapterSchema).min(1), viTerms: viTermsFileSchema });
export type Content = z.infer<typeof contentSchema>;

// ---------------------------------------------------------------- Inhalte für die Spielregeln

/**
 * Inhalte ohne Zeichnungen, Story-Texte und Begriffsliste: alles, was die Spielregeln brauchen.
 * Der Worker bündelt nur das (generated/content-rules.json), die App das volle Bündel.
 */
export type RulesChapter = Omit<Chapter, 'rooms' | 'pieces' | 'story' | 'roof' | 'opening' | 'route' | 'films' | 'boat'> & {
  rooms: Omit<Room, 'art' | 'front' | 'view' | 'hatch'>[];
  pieces: Omit<Piece, 'art'>[];
};
export interface RulesContent {
  chapters: RulesChapter[];
}

export function toRulesContent(content: Content): RulesContent {
  return {
    chapters: content.chapters.map(({ story: _story, roof: _roof, opening: _opening, route: _route, films: _films, boat: _boat, rooms, pieces, ...chapter }) => ({
      ...chapter,
      rooms: rooms.map(({ art: _art, front: _front, view: _view, hatch: _hatch, ...room }) => room),
      pieces: pieces.map(({ art: _art, ...piece }) => piece),
    })),
  };
}

// ---------------------------------------------------------------- Prüfungen über Dateigrenzen

/** Zerlegt eine .svg-Datei in viewBox und Inhalt. Liefert bei Verstößen eine Fehlermeldung statt SvgArt. */
export function parseSvg(source: string): SvgArt | string {
  const match = /^\s*<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(source);
  if (!match) return 'kein einzelnes <svg>-Wurzelelement';
  const viewBox = /\bviewBox="([^"]+)"/.exec(match[1] ?? '')?.[1];
  if (!viewBox) return 'viewBox fehlt';
  const body = (match[2] ?? '').trim();
  if (!body) return 'SVG ist leer';
  // Inhalte werden inline in die Seite gesetzt: kein Skript, nichts Externes, keine Rasterbilder. Handler zählen auch
  // ohne Leerzeichen davor – der HTML-Parser macht aus `"onclick=` und `/onclick=` ein Attribut.
  if (/<script|<foreignObject|<image|<img\b|<iframe\b|<embed\b|<object\b|<a\b|<link\b|<meta\b|<base\b|[\s"'/]on\w+\s*=|javascript:|https?:/i.test(body)) {
    return 'enthält Skript, externe Verweise oder Rasterbilder';
  }
  // Verweise zeigen nur in die Zeichnung selbst (href="#…", url(#…)), auch ohne Schema wie "//host/bild.png".
  if (/\bhref\s*=\s*(?!["']?#)/i.test(body) || /url\(\s*(?!["']?#)/i.test(body)) return 'enthält einen Verweis, der nicht in die Zeichnung selbst zeigt';
  // Ein <style> in einer Inline-SVG gälte für die ganze Seite.
  if (/<style\b/i.test(body)) return 'enthält ein <style>-Element';
  // Gestaltungsvorgaben: keine SVG-Filter (würden bei jeder Bewegung neu gerechnet; auch nicht als Attribut oder
  // CSS-Eigenschaft) und keine Schrift in Zeichnungen – Namen schreibt die App, damit sie lesbar bleiben und durch die
  // Begriffsprüfung laufen.
  if (/<filter\b|\bfilter\s*[:=]/i.test(body)) return 'enthält einen SVG-Filter';
  if (/<(text|textPath|tspan)\b/i.test(body)) return 'enthält Text – Namen schreibt die App';
  return { viewBox, body };
}

function duplicates(values: string[]): string[] {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
}

/** Alle Texte in einem Stück Inhalt, wie tief sie auch liegen. */
function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textsIn);
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(textsIn);
  return [];
}

/** Die Wörter eines Texts, klein geschrieben und in einheitlicher Zeichenform. */
const wordsOf = (s: string) => s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
/** Ein Wort mit Buchstaben außerhalb von a–z: In den englischen Texten sind das die vietnamesischen Einsprengsel. */
const isForeign = (word: string) => /[^a-z]/.test(word);

/**
 * Bezüge zwischen den Inhaltsdateien. Liefert eine Liste von Problemen (leer = in Ordnung).
 * Ob ein Kapitel vollständig ist, prüft `checkComplete`.
 */
export function checkContent(content: Content): string[] {
  const problems: string[] = [];
  const terms = new Set(content.viTerms.map((t) => t.term));
  const needTerm = (term: string, where: string) => {
    if (!terms.has(term)) problems.push(`${where}: "${term}" fehlt in vi-terms.json`);
  };
  // Vietnamesisches mitten im Text (ein Gericht in einer Frage, ein Wort in einer Szene): Jedes Wort mit
  // Sonderbuchstaben muss in einem Begriff der Liste vorkommen.
  const termWords = new Set(content.viTerms.flatMap((t) => wordsOf(t.term)));
  const needWords = (value: unknown, where: string) => {
    for (const word of new Set(textsIn(value).flatMap(wordsOf).filter(isForeign))) {
      if (!termWords.has(word)) problems.push(`${where}: das Wort "${word}" steht in keinem Begriff von vi-terms.json`);
    }
  };

  for (const dup of duplicates(content.chapters.map((c) => String(c.number)))) problems.push(`Kapitelnummer ${dup} doppelt`);
  // Ein Haus geht von Kapitel n zu Kapitel n + 1 (chapterAfter in shared/rules.ts) – eine Lücke wäre ein Ende.
  content.chapters.forEach((chapter, index) => {
    if (chapter.number !== index + 1) problems.push(`Kapitel ${chapter.number} steht an Stelle ${index + 1}: Kapitel sind fortlaufend ab 1 nummeriert`);
  });
  // ids gelten über alle Kapitel: Eine veraltete Aktion aus einem früheren Kapitel darf nie etwas im laufenden
  // treffen, knowme.judge sucht Aufgaben über alle Kapitel, und Zeichnungen stehen in derselben Seite.
  const across = (label: string, ids: string[]) => {
    for (const dup of duplicates(ids)) if (content.chapters.length > 1) problems.push(`${label} "${dup}" kommt in mehr als einem Kapitel vor`);
  };
  const each = <T,>(pick: (chapter: Content['chapters'][number]) => T[]) => content.chapters.flatMap((c) => [...new Set(pick(c))]);
  across('Aufgabe', each((c) => c.tasks.map((t) => t.id)));
  across('Stück', each((c) => c.pieces.map((p) => p.id)));
  across('Raum', each((c) => c.rooms.map((r) => r.id)));
  across('Platz', each((c) => c.rooms.flatMap((r) => r.spots.map((s) => s.id))));
  across('Gutschein', each((c) => c.coupons.map((x) => x.id)));
  across('Szene', each((c) => c.story.map((x) => x.id)));
  across('Halt', each((c) => stopsOf(c.route).map((s) => s.id)));
  across('Karte', each((c) => c.route?.maps.map((m) => m.id) ?? []));
  across('Film', each((c) => c.films?.map((f) => f.id) ?? []));

  for (const chapter of content.chapters) {
    const at = `Kapitel ${chapter.number}`;
    needTerm(chapter.titleVi, `${at} titleVi`);

    for (const dup of duplicates(chapter.taskOrder)) problems.push(`${at}: Aufgabe "${dup}" doppelt in taskOrder`);
    for (const dup of duplicates(chapter.rooms.flatMap((r) => r.spots.map((s) => s.id)))) {
      problems.push(`${at}: Platz "${dup}" doppelt`);
    }
    if (chapter.milestones.some((m, i) => i > 0 && m <= (chapter.milestones[i - 1] ?? 0))) {
      problems.push(`${at}: milestones nicht aufsteigend`);
    }

    const milestones = new Set(chapter.milestones);
    const needMilestone = (m: number, where: string) => {
      if (!milestones.has(m)) problems.push(`${at}: ${where} verweist auf unbekannten Meilenstein ${m}`);
    };
    for (const scene of chapter.story) needMilestone(scene.milestone, `Szene "${scene.id}"`);
    for (const coupon of chapter.coupons) needMilestone(coupon.milestone, `Gutschein "${coupon.id}"`);

    const spotKinds = new Set(chapter.rooms.flatMap((r) => r.spots.map((s) => s.kind)));
    for (const piece of chapter.pieces) {
      if (piece.milestone !== undefined) needMilestone(piece.milestone, `Stück "${piece.id}"`);
      if (piece.nameVi) needTerm(piece.nameVi, `${at} Stück "${piece.id}" nameVi`);
      if (!piece.fits.some((kind) => spotKinds.has(kind))) problems.push(`${at}: Stück "${piece.id}" passt auf keinen Platz`);
      needWords(piece.name, `${at} Stück "${piece.id}"`);
    }

    // Alle Zeichnungen stehen inline in derselben Seite: Gleiche ids aus verschiedenen Dateien nähmen sich
    // gegenseitig Verläufe und Muster. Deshalb beginnt jede id mit der id ihrer Datei.
    const needOwnIds = (art: SvgArt | undefined, prefix: string, where: string, taken?: string) => {
      for (const [, id = ''] of art?.body.matchAll(/\bid="([^"]*)"/g) ?? []) {
        if (!id.startsWith(prefix)) problems.push(`${at}: ${where}: id "${id}" beginnt nicht mit "${prefix}"`);
        else if (taken !== undefined && id.startsWith(taken)) problems.push(`${at}: ${where}: id "${id}" beginnt mit "${taken}", das dem Vordergrund gehört`);
      }
    };
    for (const piece of chapter.pieces) needOwnIds(piece.art, `${piece.id}-`, `Zeichnung von Stück "${piece.id}"`);
    for (const room of chapter.rooms) {
      needOwnIds(room.art, `${room.id}-`, `Zeichnung von Raum "${room.id}"`, `${room.id}-front-`);
      needOwnIds(room.front, `${room.id}-front-`, `Vordergrund von Raum "${room.id}"`);
    }
    needOwnIds(chapter.roof, 'roof-', 'Zeichnung des Dachs');
    if (chapter.opening) {
      needOwnIds(chapter.opening.art, 'opening-', 'Zeichnung des Auftakts', 'opening-front-');
      needOwnIds(chapter.opening.front, 'opening-front-', 'Vordergrund des Auftakts');
      // Beide liegen genau übereinander.
      if (chapter.opening.art.viewBox !== chapter.opening.front.viewBox) problems.push(`${at}: opening.svg und opening.front.svg brauchen dieselbe viewBox`);
      needWords([chapter.opening.text, chapter.opening.button ?? ''], `${at} Auftakt`);
    }

    needWords(chapter.title, `${at} title`);
    for (const task of chapter.tasks) needWords(task, `${at} Aufgabe "${task.id}"`);
    for (const scene of chapter.story) needWords([scene.title, scene.text], `${at} Szene "${scene.id}"`);
    for (const coupon of chapter.coupons) needWords(coupon.text, `${at} Gutschein "${coupon.id}"`);
    for (const room of chapter.rooms) needWords(room.name, `${at} Raum "${room.id}"`);

    if (chapter.kind === 'house' && chapter.route) problems.push(`${at}: ein Haus hat keine Route`);
    if (chapter.kind === 'trip') {
      if (!chapter.route) problems.push(`${at}: eine Reise braucht route.json mit Karten und Halten`);
      else problems.push(...checkTrip(chapter, chapter.route, at, needTerm, needWords, needOwnIds));
    }
    if (!chapter.boat) {
      const onBoard = chapter.rooms.filter((room) => room.view !== undefined || room.from !== undefined || room.hatch !== undefined || room.spots.some((s) => s.from !== undefined));
      for (const room of onBoard) problems.push(`${at}: Raum "${room.id}": view, from und hatch gibt es nur auf einem Boot (boat.json)`);
    } else if (!isTrip(chapter)) problems.push(`${at}: ein Boot gibt es nur auf einer Reise`);
    else {
      const { boat, rooms, route, milestones: ends } = chapter;
      problems.push(...checkBoat({ boat, rooms, legs: legSpans(ends), crossing: route.crossing?.tasks ?? 0 }).map((problem) => `${at}: ${problem}`));
      for (const { id: rig, art } of boat.rigs) needOwnIds(art, `rig-${rig}-`, `Rigg "${rig}"`);
      for (const { id: part, art } of boat.parts) needOwnIds(art, `part-${part}-`, `Werft-Teil "${part}"`);
      needOwnIds(boat.below, 'below-', 'Wasser unter Deck');
      for (const { id: yard, meeting, steps } of boat.yards) needWords([meeting.hint, meeting.title, meeting.text, steps.map((step) => step.board.text)], `${at} Werft "${yard}"`);
    }
    problems.push(...checkFilms(chapter, at, needTerm, needWords));
  }
  return problems;
}

/** Alle Halte einer Route, auch die, die nur zur Wahl stehen. */
export function stopsOf(route: Route | undefined): Stop[] {
  return route ? [...route.stops, ...(route.forks ?? []).map((fork) => fork.other)] : [];
}

/** Filme eines Kapitels: Jeder hat einen eigenen Anlass, den es gibt. Ihre Drehbücher prüft schon das Schema. */
function checkFilms(chapter: Chapter, at: string, needTerm: (term: string, where: string) => void, needWords: (value: unknown, where: string) => void): string[] {
  const problems: string[] = [];
  const films = chapter.films ?? [];
  // Wiederansehen lassen sie sich im Reisetagebuch, und das gibt es nur auf einer Reise.
  if (films.length > 0 && !isTrip(chapter)) problems.push(`${at}: Filme gibt es nur auf einer Reise`);
  for (const { id: film, title, when, captions, gate } of films) {
    const where = `${at} Film "${film}"`;
    if (when.at === 'arrive' && !stopsOf(chapter.route).some((stop) => stop.id === when.stop)) problems.push(`${where}: den Halt "${when.stop}" gibt es nicht`);
    if (when.at === 'milestone' && !chapter.milestones.includes(when.milestone)) problems.push(`${where} verweist auf unbekannten Meilenstein ${when.milestone}`);
    for (const { kind, lines } of captions) if (kind === 'sub') needTerm(lines.join(' '), where);
    needWords([title, captions.map(({ lines }) => lines), gate?.label ?? ''], where);
  }
  // Zwei Filme am selben Anlass liefen gleich nacheinander.
  for (const dup of duplicates(films.map(({ when }) => Object.values(when).join(' ')))) problems.push(`${at}: zwei Filme am selben Anlass (${dup})`);
  for (const dup of duplicates(films.map((f) => f.id))) problems.push(`${at}: Film "${dup}" doppelt`);
  return problems;
}

/** Was eine Reise zusätzlich stimmen muss: Maße von Bus und Landschaften, Karten, Halte und Schiff. */
function checkTrip(
  chapter: Chapter,
  route: Route,
  at: string,
  needTerm: (term: string, where: string) => void,
  needWords: (value: unknown, where: string) => void,
  needOwnIds: (art: SvgArt | undefined, prefix: string, where: string, taken?: string) => void,
): string[] {
  const problems: string[] = [];
  if (chapter.roof) problems.push(`${at}: eine Reise hat kein Dach (roof.svg würde nie gezeigt)`);
  const legs = legSpans(chapter.milestones);

  /** Maße der Landschaft hinter dem, womit das Paar unterwegs ist: an Halt i, ohne Angabe die auf See. */
  let sceneryAt: (stop?: number) => { width: number; height: number };
  let sceneryIs: string;
  if (chapter.boat) {
    const height = boatHeight(chapter.rooms);
    // Am Halt ist schon Platz für das, was die Werft dort anbaut; auf See ist das Bild so breit wie das größte Boot.
    const widthFrom = (task: number) => layOut(chapter.rooms, 'deck', task).width + 2 * BOAT_MARGIN;
    sceneryAt = (stop) => ({ width: widthFrom(stop === undefined ? Infinity : (legs[stop]?.last ?? 0) + 1), height });
    sceneryIs = `Breite des Boots nach diesem Halt + 2 · ${BOAT_MARGIN}, Höhe der Rumpfteile`;
  } else {
    // Bus und Landschaft im selben Maß: Durch die Fenster und unter der Markise sieht man die Landschaft genau dort,
    // wo sie hinter dem Bus liegt.
    const { width, height } = busSize(chapter.rooms);
    if (width < TRIP.minBusWidth) problems.push(`${at}: der Bus ist schmaler als ${TRIP.minBusWidth}`);
    for (const room of chapter.rooms) {
      const box = viewBoxOf(room.art);
      if (!box || box.x !== 0 || box.y !== 0 || box.width !== width) problems.push(`${at}: Raum "${room.id}" braucht die viewBox 0 0 ${width} <Höhe> – alle Bus-Räume sind gleich breit`);
    }
    sceneryAt = () => ({ width: width + 2 * TRIP.busLeft, height });
    sceneryIs = `Breite des Busses + 2 · ${TRIP.busLeft}, Höhe = Summe der Bus-Räume`;
    if (route.crossing) problems.push(`${at}: Tage auf See (crossing) gibt es nur mit einem Boot`);
  }
  const needScenery = (art: SvgArt, stop: number | undefined, where: string) => {
    const box = viewBoxOf(art);
    const { width, height } = sceneryAt(stop);
    if (box && box.x === 0 && box.y === 0 && box.width === width && box.height === height) return box;
    problems.push(`${where} braucht die viewBox 0 0 ${width} ${height} (${sceneryIs})`);
    return null;
  };
  if (route.crossing) {
    needScenery(route.crossing.art, undefined, `${at}: crossing.svg`);
    if (route.crossing.front) needScenery(route.crossing.front, undefined, `${at}: crossing.front.svg`);
    needOwnIds(route.crossing.art, 'crossing-', 'Zeichnung der See', 'crossing-front-');
    needOwnIds(route.crossing.front, 'crossing-front-', 'Vordergrund der See');
    for (const { first, last } of legs) if (first + route.crossing.tasks > last) problems.push(`${at}: Aufgaben ${first}–${last} liegen ganz auf See, der Halt käme nie in Sicht`);
  }
  if (chapter.boat) needScenery(chapter.boat.below, undefined, `${at}: boat/below.svg`);

  // Jede Karte und jeder Halt genau einmal: Die App zeigt sie nach ihrer id (eine doppelte bräche Home ab), und die
  // Reihenfolge der Karten bestimmt die Wege zwischen ihnen.
  for (const dup of duplicates(route.maps.map((m) => m.id))) problems.push(`${at}: Karte "${dup}" steht mehrfach in route.json`);
  for (const dup of duplicates(stopsOf(route).map((s) => s.id))) problems.push(`${at}: Halt "${dup}" steht mehrfach in route.json`);

  const maps = new Map(route.maps.map((m, index) => [m.id, { map: m, index }]));
  for (const map of route.maps) {
    needWords(map.name, `${at} Karte "${map.id}"`);
    needOwnIds(map.art, `${map.id}-`, `Zeichnung der Karte "${map.id}"`, `${map.id}-ferry-`);
    const box = viewBoxOf(map.art);
    if (!box) problems.push(`${at}: Karte "${map.id}" hat keine lesbare viewBox`);
    else if (box.x !== 0 || box.y !== 0 || box.width !== TRIP.mapWidth) {
      problems.push(`${at}: Karte "${map.id}" braucht die viewBox 0 0 ${TRIP.mapWidth} <Höhe> – alle Karten sind gleich breit`);
    }
    if (map.ferry) {
      if (!map.ferryArt) problems.push(`${at}: Karte "${map.id}" hat ein Schiff, aber ${map.id}.ferry.svg fehlt`);
      needOwnIds(map.ferryArt, `${map.id}-ferry-`, `Zeichnung des Schiffs auf "${map.id}"`);
      for (const [side, p] of [['from', map.ferry.from], ['to', map.ferry.to]] as const) {
        if (box && !inside(p, box, 0)) problems.push(`${at}: Schiff auf "${map.id}" liegt bei ${side} außerhalb der Karte`);
      }
    } else if (map.ferryArt) problems.push(`${at}: Karte "${map.id}" hat eine Schiffszeichnung, aber kein ferry`);
  }

  const forks = route.forks ?? [];
  const choices = [...route.stops.map((stop, at) => ({ stop, at })), ...forks.map(({ other, at }) => ({ stop: other, at }))];
  choices.forEach(({ stop, at: i }, index) => {
    const where = `${at} Halt "${stop.id}"`;
    if (stop.nameVi) needTerm(stop.nameVi, `${where} nameVi`);
    needWords([stop.name, stop.nameInText ?? '', stop.region, stop.postcard.text], where);
    needOwnIds(stop.art, `${stop.id}-`, `Landschaft von Halt "${stop.id}"`, `${stop.id}-front-`);
    needOwnIds(stop.front, `${stop.id}-front-`, `Vordergrund von Halt "${stop.id}"`);
    if (stop.front && !chapter.boat) problems.push(`${where}: einen Vordergrund hat ein Halt nur mit einem Boot`);
    if (stop.front) needScenery(stop.front, i, `${where}: der Vordergrund`);
    if (stop.instead) {
      needWords(stop.instead, where);
      if (!forks.some((fork) => fork.at === i)) problems.push(`${where}: andere Texte (instead) hat nur ein Halt, der zur Wahl steht`);
      for (const [taskId, texts] of Object.entries(stop.instead.tasks ?? {})) {
        const n = chapter.taskOrder.indexOf(taskId) + 1;
        const task = chapter.tasks.find((t) => t.id === taskId);
        if (!task || n < (legs[i]?.first ?? 0) || n > (legs[i]?.last ?? 0)) problems.push(`${where}: instead nennt "${taskId}", das ist keine Aufgabe dieses Halts`);
        else for (const key of Object.keys(texts)) if (typeof task[key as keyof Task] !== 'string') problems.push(`${where}: Aufgabe "${taskId}" hat kein Feld "${key}"`);
      }
    }

    const box = needScenery(stop.art, i, `${where}: die Landschaft`);
    if (box) {
      const { crop } = stop.postcard;
      if (crop.x < 0 || crop.y < 0 || crop.x + crop.width > box.width || crop.y + crop.height > box.height) problems.push(`${where}: Postkarten-Ausschnitt liegt nicht in der Landschaft`);
      if (Math.abs(crop.width / crop.height / TRIP.postcardRatio - 1) > 0.01) problems.push(`${where}: Postkarten-Ausschnitt ist nicht 3:2`);
    }

    const on = maps.get(stop.map);
    if (!on) {
      problems.push(`${where}: Karte "${stop.map}" steht nicht in route.json`);
      return;
    }
    if (on.map.ferry) problems.push(`${where}: liegt auf dem Meeresband "${stop.map}"`);
    const mapBox = viewBoxOf(on.map.art);
    if (mapBox && !inside(stop, mapBox, TRIP.mapMargin)) problems.push(`${where}: liegt weniger als ${TRIP.mapMargin} vom Rand der Karte entfernt oder außerhalb`);
    for (const { stop: other } of choices.slice(index + 1)) {
      if (other.map === stop.map && Math.hypot(other.x - stop.x, other.y - stop.y) < TRIP.minStopGap) problems.push(`${where}: liegt näher als ${TRIP.minStopGap} an "${other.id}"`);
    }
    // Die Route läuft von oben nach unten durch die Karten: Wechselt sie die Karte, liegt genau ein Meeresband dazwischen.
    const next = stop === route.stops[i] ? route.stops[i + 1] : undefined;
    const then = next ? maps.get(next.map) : undefined;
    if (then && then.index !== on.index) {
      const between = route.maps[on.index + 1];
      if (then.index !== on.index + 2 || !between?.ferry) problems.push(`${where}: zwischen "${stop.map}" und "${next?.map}" liegt nicht genau ein Meeresband mit Schiff`);
    }
  });
  for (const map of route.maps) {
    if (!map.ferry && !route.stops.some((s) => s.map === map.id)) problems.push(`${at}: auf Karte "${map.id}" liegt kein Halt`);
  }
  problems.push(...checkCourse(chapter, route, legs).map((problem) => `${at}: ${problem}`));
  if (route.start) needWords(route.start.name, `${at} Starthafen`);
  return problems;
}

/** Kurswahlen, Starthafen und Wegpunkte einer Seekarte. */
function checkCourse(chapter: Chapter, route: Route, legs: { first: number; last: number }[]): string[] {
  const problems: string[] = [];
  const { forks = [], start, ways = [] } = route;
  const all = stopsOf(route);
  if ((forks.length > 0 || start || ways.length > 0) && route.maps.length !== 1) problems.push('Kurswahl, Starthafen und Wegpunkte gibt es nur auf einer einzigen Karte');
  const map = route.maps[0];
  const box = map ? viewBoxOf(map.art) : null;

  for (const dup of duplicates(forks.map((fork) => fork.question))) problems.push(`zwei Kurswahlen hängen an derselben Frage "${dup}"`);
  for (const { at, question } of forks) {
    const where = `Kurswahl "${question}"`;
    if (forks.some((fork) => fork.at === at + 1)) problems.push(`${where}: zwei Halte zur Wahl liegen direkt hintereinander`);
    const task = chapter.tasks.find((t) => t.id === question);
    if (task?.type !== 'knowme' || task.answer.kind !== 'choice' || task.answer.options.length !== 2) problems.push(`${where}: braucht eine Frage mit genau zwei Antworten`);
    // Gewählt ist, bevor die erste Aufgabe des Halts erscheint – frühestens an dem davor, sonst stünde die Antwort zu lange fest.
    const n = chapter.taskOrder.indexOf(question) + 1;
    const before = legs[at - 1];
    if (task && (!before || n < before.first || n > before.last)) problems.push(`${where}: muss eine Aufgabe des Halts davor sein`);
  }

  if (start) {
    if (start.map !== map?.id) problems.push(`Starthafen: Karte "${start.map}" steht nicht in route.json`);
    if (box && !inside(start, box, TRIP.mapMargin)) problems.push(`Starthafen: liegt weniger als ${TRIP.mapMargin} vom Rand der Karte entfernt oder außerhalb`);
    for (const stop of all) if (Math.hypot(stop.x - start.x, stop.y - start.y) < TRIP.minStopGap / 2) problems.push(`Starthafen: liegt zu nah an "${stop.id}"`);
  }
  /** Die Stelle eines Halts in der Reise; der Starthafen liegt vor dem ersten. */
  const place = (name: string): number => {
    if (name === START) return start ? -1 : NaN;
    const index = route.stops.findIndex((s) => s.id === name);
    return index >= 0 ? index : (forks.find((f) => f.other.id === name)?.at ?? NaN);
  };
  for (const { from, to, via } of ways) {
    const where = `Weg "${from}" → "${to}"`;
    if (place(to) !== place(from) + 1) problems.push(`${where}: das sind keine zwei Halte hintereinander`);
    if (box) for (const [x, y] of via) if (!inside({ x, y }, box, 0)) problems.push(`${where}: Wegpunkt ${x}, ${y} liegt außerhalb der Karte`);
  }
  for (const dup of duplicates(ways.map(({ from, to }) => `${from} → ${to}`))) problems.push(`Weg ${dup} steht doppelt`);
  return problems;
}

function inside(p: { x: number; y: number }, box: { x: number; y: number; width: number; height: number }, margin: number): boolean {
  return p.x >= box.x + margin && p.x <= box.x + box.width - margin && p.y >= box.y + margin && p.y <= box.y + box.height - margin;
}

/**
 * Vollständigkeit eines Kapitels: Alles, was an einem Meilenstein hängt, muss erreichbar sein und dort etwas
 * bereithalten. Liefert eine Liste von Problemen (leer = in Ordnung). Wie viele Aufgaben, Plätze und Stücke
 * ein Kapitel haben soll, ist seine eigene Sache und steht nicht hier.
 */
export function checkComplete(content: Content): string[] {
  const problems: string[] = [];
  for (const chapter of content.chapters) {
    const at = `Kapitel ${chapter.number}`;
    for (const milestone of chapter.milestones) {
      const where = `${at}: Meilenstein ${milestone}`;
      // Gezählt werden erledigte Aufgaben: Was hinter der letzten liegt, erreicht kein Haus je.
      if (milestone > chapter.taskOrder.length) problems.push(`${where} liegt hinter der letzten Aufgabe (${chapter.taskOrder.length} Aufgaben)`);
      const scenes = chapter.story.filter((scene) => scene.milestone === milestone).length;
      if (scenes !== 1) problems.push(`${where} braucht genau eine Story-Szene, hat ${scenes}`);
      // Im Geschenk liegt ein fester Gutschein oder – wenn auch kein geheimer hinterlegt wurde – ein Dekostück.
      const decos = chapter.pieces.filter((piece) => piece.milestone === milestone).length;
      const fixed = chapter.coupons.some((coupon) => coupon.milestone === milestone);
      if (decos > 1) problems.push(`${where} hat ${decos} Dekostücke – nur eines käme je ins Geschenk`);
      if (decos > 0 && fixed) problems.push(`${where} hat einen festen Gutschein und ein Dekostück – das Dekostück käme nie ins Geschenk`);
      if (decos === 0 && !fixed) problems.push(`${where} hat weder einen festen Gutschein noch ein Dekostück – das Geschenk wäre leer`);
    }
    // Jeder Halt endet an einem Meilenstein, der letzte mit der letzten Aufgabe – sonst gehörten Aufgaben zu keinem Halt.
    if (chapter.route) {
      if (chapter.route.stops.length !== chapter.milestones.length) problems.push(`${at}: ${chapter.route.stops.length} Halte, aber ${chapter.milestones.length} Meilensteine – je Meilenstein endet ein Halt`);
      if (chapter.milestones.at(-1) !== chapter.taskOrder.length) problems.push(`${at}: der letzte Meilenstein muss die letzte Aufgabe sein (${chapter.taskOrder.length})`);
    }
  }
  return problems;
}
