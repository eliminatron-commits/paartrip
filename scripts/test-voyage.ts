// NUR FÜR TESTS: "Test Voyage" (Präfix t5-), eine kurze Seereise mit allem, was eine Seereise kann (Kapitel 3, Phasen C und D).
// scripts/test-chapter.ts hängt sie hinter die übrigen Testkapitel; nach generated/ kommt sie nie.
//
// Fünf Halte, zwölf Aufgaben, die erste jedes Halts noch auf See:
//   Aufgaben 1–2   Test Pier                    Aufgabe 2 ist die Kurswahl (Kapitän b)
//   Aufgaben 3–4   Test Island oder Test Reef   an Aufgabe 4 wird das Boot in zwei Hälften gelegt
//   Aufgaben 5–6   Test Cape                    das Boot ist zwei Bildschirme breit
//   Aufgaben 7–10  Test Wharf                   Baustelle in drei Schritten (8, 9, 10)
//   Aufgaben 11–12 Test Home                    drei Bildschirme breit
// Die Zeichnungen sind einfach, aber maßhaltig: Rumpfteile, Rigg, Wasser und Werft liegen so, wie es die App verlangt.
import { type Boat, type Chapter, filmFileSchema, type FilmScript, type KnowMeTask, type Piece, type Room, type Route, type ShareTask, type Stop, type SvgArt, type Task, type Yard } from '../shared/content-schema.ts';
import testFilm from './test-film.json' with { type: 'json' };

export const VOYAGE_PREFIX = 't5-';
export const VOYAGE_TERM = 'Về nhà mình';

const p = VOYAGE_PREFIX;
/** Höhe beider Ansichten; das Wasser steht an Deck bei WATER, der Boden der Kajüte bei FLOOR. */
const HEIGHT = 620;
const WATER = 500;
const DECK = 402;
const FLOOR = 512;

const drawing = (width: number, body: string, height = HEIGHT): SvgArt => ({ viewBox: `0 0 ${width} ${height}`, body });
const rect = (x: number, y: number, width: number, height: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"${more}/>`;
const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const line = (d: string, stroke: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"${more}/>`;

// ---------------------------------------------------------------- Rumpfteile

const WOOD = '#B4733F';
const LIGHT = '#E3BC82';

/** Außen: Planken, roter Streifen, helle Reling. `outline` schließt unten unter Wasser ab. */
const outside = (outline: string, rail: string) => path(outline, WOOD) + line(rail, '#C9543A', 7, ' transform="translate(0 20)"') + line(rail, LIGHT, 9);

/** Innen: Schnitt durch die Kajüte, mit Rumpfwand, Rückwand, Decke, Boden. */
const inside = (hull: string, room: string, more = '') => path(hull, WOOD) + path(room, '#5B3320') + more;
const shelf = (x: number, y: number) => rect(x - 44, y, 88, 7, LIGHT);
const porthole = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="34" fill="${LIGHT}"/><circle cx="${x}" cy="${y}" r="26" fill="#3F8F9C"/>`;

type Spot = Room['spots'][number];
function section(id: string, name: string, view: 'deck' | 'below', width: number, body: string, spots: [kind: string, x: number, y: number, size: number, from?: number][], more: Partial<Pick<Room, 'from' | 'hatch'>> = {}): Room {
  const count = new Map<string, number>();
  return {
    id: `${p}${id}`,
    name,
    view,
    ...more,
    spots: spots.map(([kind, x, y, size, from]): Spot => {
      const n = (count.get(kind) ?? 0) + 1;
      count.set(kind, n);
      return { id: `${p}${id}-${kind}-${n}`, kind, x, y, size, ...(from ? { from } : {}) };
    }),
    art: drawing(width, body),
  };
}

const FIRST_GROWTH = 5;
const SECOND_GROWTH = 11;

const rooms: Room[] = [
  section('stern', 'Stern', 'deck', 200, outside(`M10 ${DECK - 8}L34 540Q40 566 70 566H200V${DECK}Q100 ${DECK + 4} 10 ${DECK - 8}z`, `M8 ${DECK - 8}Q100 ${DECK + 4} 200 ${DECK}`) + rect(142, DECK - 34, 50, 34, '#8A5431') + rect(148, DECK - 28, 38, 28, '#3A2115'), [['ground', 97, DECK, 84], ['flag', 28, DECK - 6, 50, SECOND_GROWTH]], {
    hatch: { x: 167, y: DECK, size: 50 },
  }),
  section('aft', 'Aft deck', 'deck', 400, outside(`M0 ${DECK}H400V566H0z`, `M0 ${DECK}H400`), [['railing', 90, DECK, 80], ['ground', 250, DECK, 100]], { from: SECOND_GROWTH }),
  section('waist', 'Main deck', 'deck', 400, outside(`M0 ${DECK}H400V566H0z`, `M0 ${DECK}H400`), [['railing', 130, DECK, 80]], { from: FIRST_GROWTH }),
  section('bow', 'Bow', 'deck', 200, outside(`M0 ${DECK}Q110 ${DECK - 2} 186 ${DECK - 32}Q172 520 74 566H0z`, `M0 ${DECK}Q110 ${DECK - 2} 188 ${DECK - 33}`) + line(`M150 ${DECK - 18}L198 ${DECK - 40}`, LIGHT, 6), [['bow', 110, DECK - 6, 90]]),
  section('berth', 'Berth', 'below', 200, inside('M10 86L36 500Q44 566 92 566H200V86z', 'M30 104L54 496Q60 528 92 528H200V104z', shelf(100, 250) + rect(194, 104, 6, 424, WOOD) + line('M160 104V300M186 104V300M160 140H186M160 180H186M160 220H186M160 260H186', LIGHT, 5)), [['shelf', 100, 250, 76], ['bunk', 122, FLOOR, 130]], {
    hatch: { x: 173, y: 176, size: 52 },
  }),
  section('cabin', 'Cabin', 'below', 400, inside('M0 86H400V566H0z', 'M0 104H400V528H0z', porthole(70, 230) + shelf(320, 260) + rect(394, 104, 6, 424, WOOD)), [['bed', 180, FLOOR, 170], ['lamp', 200, 200, 84], ['shelf', 320, 260, 76]], { from: SECOND_GROWTH }),
  section('saloon', 'Saloon', 'below', 400, inside('M0 86H400V566H0z', 'M0 104H400V528H0z', shelf(150, 270) + rect(394, 104, 6, 424, WOOD)), [['galley', 90, FLOOR, 140], ['lamp', 236, 200, 84], ['shelf', 150, 270, 76], ['dinette', 290, FLOOR, 150], ['wall', 330, 300, 80]], { from: FIRST_GROWTH }),
  section('forepeak', 'Forepeak', 'below', 200, inside('M0 86H188Q176 440 92 566H0z', 'M0 104H168Q158 430 84 528H0z', porthole(118, 210) + shelf(60, 430)), [['wall', 48, 290, 76], ['shelf', 60, 430, 76]]),
];

// ---------------------------------------------------------------- Rigg, See, Werft

const CLOTH = '#F3E9D2';
/** Ein Mast bei x mit Gaffelsegel nach achtern, `reach` breit, und wahlweise einer Fock bis `tip`. */
function mast(x: number, reach: number, tip: number | null, top = 72): string {
  const sail = path(`M${x - 8} ${top + 60}L${x - reach * 0.7} ${top}Q${x - reach * 0.95} 210 ${x - reach} 342L${x - 6} 350z`, CLOTH) + rect(x - reach * 0.62, 220, 32, 28, '#3E8B9A', ` transform="rotate(-4 ${x - reach * 0.62} 220)"`) + rect(x - reach * 0.36, 266, 22, 20, '#D8808C', ` transform="rotate(5 ${x - reach * 0.36} 266)"`);
  const jib = tip === null ? '' : path(`M${x + 10} ${top + 20}L${tip} 366Q${(x + tip) / 2} 348 ${x + 22} 358Q${x + 34} 220 ${x + 10} ${top + 20}z`, '#DAD6C6');
  return sail + jib + line(`M${x - reach - 6} 346L${x} 352`, WOOD, 6) + line(`M${x} ${top - 8}V${DECK}`, WOOD, 9);
}
const furled = (x: number) => line(`M${x} 64V${DECK}`, WOOD, 9) + path(`M${x - 120} 352Q${x - 60} 330 ${x - 4} 344L${x - 4} 356z`, CLOTH) + line(`M${x - 126} 354L${x} 356`, WOOD, 6);

/** Himmel, Sonne, ein Strich Land, Meer bis hinunter. */
function seascape(width: number, id: string, land: string, colors: [string, string, string]): SvgArt {
  const [top, low, sea] = colors;
  const gradient = `<defs><linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs>`;
  return drawing(width, `${gradient}${rect(0, 0, width, 470, `url(#${id}-sky)`)}<circle cx="${width - 330}" cy="330" r="40" fill="#F7D9A0"/>${land}${rect(0, 466, width, 154, sea)}`);
}
/** Das Wasser vor dem Rumpf: halb durchsichtig, mit einer Wellenkante. */
const waves = (width: number, color: string): SvgArt => {
  const crest = 'q20-9 40 0t40 0'.repeat(Math.ceil(width / 80));
  return drawing(width, path(`M0 ${WATER}${crest}V${HEIGHT}H0z`, color, ' opacity=".88"'));
};
const hills = (from: number, to: number, height: number, color: string) => path(`M${from} 470Q${(from * 2 + to) / 3} ${470 - height * 1.6} ${(from + to) / 2} ${470 - height * 0.7}T${to} 470z`, color);
const palm = (x: number) => line(`M${x} 470Q${x + 6} 420 ${x + 2} 372`, '#6B4A2C', 6) + line(`M${x + 2} 372q-30-14-44 12M${x + 2} 372q30-16 46 10M${x + 2} 372q-12-30-34-26M${x + 2} 372q14-30 36-22`, '#3E6B45', 7);

const parts: Record<string, SvgArt> = {
  pier: drawing(400, rect(0, 6, 400, 12, '#8A5B36') + rect(60, 18, 12, 92, '#5A3A22') + rect(330, 18, 12, 92, '#5A3A22'), 110),
  pontoon: drawing(100, rect(2, 0, 96, 6, LIGHT) + rect(6, 6, 88, 24, '#D0603F', ' rx="8"'), 30),
  scaffold: drawing(200, line('M6 4V296M100 4V296M194 4V296M0 60H200M0 150H200', '#D9B380', 6) + '<circle cx="6" cy="6" r="14" fill="#F7D07A" opacity=".55"/><circle cx="6" cy="6" r="6" fill="#FFE9B0"/>', 300),
  frames: drawing(240, rect(0, 150, 240, 8, LIGHT) + [20, 60, 100, 140, 180, 220].map((x) => line(`M${x} 150Q${x - 12} 70 ${x} 8`, LIGHT, 8)).join('') + rect(10, 158, 220, 22, '#D0603F', ' rx="8"'), 180),
  tarp: drawing(260, path('M6 40Q130-20 254 40L260 170H0z', '#4C6E78') + rect(28, 96, 60, 40, '#F7D07A') + rect(150, 96, 60, 40, '#F7D07A') + rect(10, 170, 240, 24, '#D0603F', ' rx="8"'), 194),
  plank: drawing(200, rect(0, 0, 200, 10, LIGHT) + line('M4 6Q100 44 196 6', '#8A5B36', 3), 30),
  post: drawing(40, rect(12, 0, 16, 400, '#5A3A22'), 400),
};

type Step = Yard['steps'][number];
const pierAlong = (world: number): Step['parts'] => Array.from({ length: world / 400 }, (_, i) => ({ part: 'pier', view: 'deck', x: 200 + 400 * i, y: 540, width: 400 }));
const floats = (xs: number[]): Step['parts'] => xs.flatMap((x) => [{ part: 'pontoon', view: 'deck' as const, x, y: 552, width: 96 }, { part: 'pontoon', view: 'below' as const, x, y: 590, width: 96 }]);

const yards: Yard[] = [
  {
    id: 'carpenter',
    meeting: { hint: 'Somebody is knocking on your boat', title: 'The middle of a test', text: MEETING('front and the back of a long one', 'middle') },
    steps: [
      {
        from: 4,
        board: { text: 'Do not step into the middle. There is no middle.', x: 400, y: 390 },
        lift: 14,
        split: true,
        parts: [...pierAlong(800), ...floats([70, 150, 640, 710]), { part: 'plank', view: 'deck', x: 400, y: 420, width: 420, front: true }, { part: 'post', view: 'below', x: 400, y: HEIGHT, width: 40 }],
      },
    ],
  },
  {
    id: 'shipwright',
    meeting: { hint: 'Somebody has been expecting you', title: 'One test cabin, please', text: MEETING('two ends of a yacht', 'cabin') },
    steps: [
      { from: 8, board: { text: 'Still fits. I check every Monday.', x: 890, y: 300 }, rig: 'furled-long', parts: [...pierAlong(1200), { part: 'tarp', view: 'deck', x: 1040, y: 548, width: 260 }, { part: 'tarp', view: 'below', x: 1000, y: 580, width: 340 }] },
      {
        from: 9,
        board: { text: 'The penguin does not work here.', x: 890, y: 300 },
        lift: 14,
        rig: 'furled-long',
        parts: [...pierAlong(1200), ...floats([80, 240, 400, 560, 700]), { part: 'tarp', view: 'deck', x: 1040, y: 548, width: 260 }, { part: 'tarp', view: 'below', x: 1000, y: 580, width: 340 }, { part: 'scaffold', view: 'deck', x: 210, y: 540, width: 200, front: true }],
      },
      {
        from: 10,
        board: { text: 'Please stop saying wow. I am working.', x: 400, y: 390 },
        lift: 14,
        split: true,
        parts: [...pierAlong(1200), ...floats([80, 150, 660, 800, 960, 1100]), { part: 'frames', view: 'deck', x: 400, y: 548, width: 240 }, { part: 'frames', view: 'below', x: 400, y: 580, width: 300 }],
      },
    ],
  },
];

function MEETING(what: string, part: string): string {
  return `On the pier somebody is already knocking on your boat, three times at the bow and three times at the stern. This person builds boats and only exists for testing, which does not seem to bother anybody. 'These are the ${what},' says the voice behind the lamp. 'Somebody has left out the ${part}.' You ask what that costs. 'You hold the lamp,' says the voice, and hands it to you.`;
}

const boat: Boat = {
  sizes: [{ from: 1, rig: 'small' }, { from: FIRST_GROWTH, rig: 'long' }, { from: SECOND_GROWTH, rig: 'yacht' }],
  rigs: [
    { id: 'furled-long', art: drawing(800, furled(500)) },
    { id: 'long', art: drawing(800, mast(500, 300, 782)) },
    { id: 'small', art: drawing(400, mast(222, 180, 384)) },
    { id: 'yacht', art: drawing(1200, mast(330, 200, null, 130) + mast(860, 330, 1180)) },
  ],
  parts: Object.entries(parts).map(([id, art]) => ({ id, art })),
  below: drawing(2000, `<defs><linearGradient id="below-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F7C86"/><stop offset="1" stop-color="#123842"/></linearGradient></defs>${rect(0, 0, 2000, HEIGHT, 'url(#below-water)')}${line(`M0 60${'q25-10 50 0t50 0'.repeat(20)}`, '#8CC9CC', 4, ' opacity=".6"')}`),
  yards,
};

// ---------------------------------------------------------------- Halte und Karte

const stop = (id: string, name: string, width: number, at: [number, number], label: Stop['label'], land: string, colors: [string, string, string], more: Partial<Stop> = {}): Stop => ({
  id: `${p}${id}`,
  name,
  region: 'Test Sea',
  map: `${p}sea`,
  x: at[0],
  y: at[1],
  label,
  postcard: { crop: { x: 330, y: 180, width: 540, height: 360 }, text: 'Greetings from a stop that only exists for testing. The sea is flat, the sky is flat, and we like it here.' },
  art: seascape(width, `${p}${id}`, land, colors),
  front: waves(width, colors[2]),
  ...more,
});

const DAWN: [string, string, string] = ['#1F4E5A', '#C98B7B', '#2F7C86'];
const route = (course: string, words: string, scene: string): Route => ({
  maps: [
    {
      id: `${p}sea`,
      name: 'Test Sea',
      art: drawing(400, rect(0, 0, 400, 600, '#2F7C86') + path('M150 0Q210 90 160 170Q120 250 190 300Q240 340 210 420L260 420Q300 330 250 280Q200 230 250 160Q290 80 260 0z', '#C9B27C') + path('M0 430Q70 440 90 520T60 600H0z', '#C9B27C'), 600),
    },
  ],
  stops: [
    stop('pier', 'Test Pier', 1200, [330, 150], 'left', hills(0, 700, 90, '#3B5F56') + palm(420), DAWN),
    stop('island', 'Test Island', 1600, [330, 250], 'left', hills(700, 1500, 120, '#2F6B52') + palm(560) + palm(1260), ['#1F4E5A', '#D89A72', '#3E8E7E']),
    stop('cape', 'Test Cape', 1600, [300, 430], 'right', hills(200, 1500, 160, '#5E6B78'), ['#24405E', '#B98BA0', '#3A6F8E']),
    stop('wharf', 'Test Wharf', 2000, [120, 380], 'above', hills(500, 1900, 140, '#6B5B66'), ['#2A3F5A', '#C08A7A', '#37697E']),
    stop('home', 'Test Home', 2000, [150, 540], 'right', hills(0, 900, 70, '#3E5C4C') + rect(560, 400, 90, 70, '#8C4A3A') + path('M548 404L605 356 662 404z', '#5B3326') + rect(596, 424, 20, 20, '#FFE2A0'), ['#1B3A4B', '#A8748A', '#2D5F70'], { light: true }),
  ],
  forks: [
    {
      at: 1,
      question: course,
      captain: 'b',
      other: stop('reef', 'Test Reef', 1600, [60, 220], 'right', hills(500, 1500, 18, '#D8C48E') + palm(620) + palm(900) + palm(1180), ['#1F5A66', '#E0B48A', '#46A09A'], {
        instead: {
          scene: { title: 'The other island', text: scene },
          tasks: { [words]: { prompt: 'Write down one small thing you would love to do together on this reef.' } },
        },
      }),
    },
  ],
  start: { name: 'Test Harbour Wall', map: `${p}sea`, x: 310, y: 60, label: 'right' },
  ways: [
    { from: 'start', to: `${p}pier`, via: [[350, 100]] },
    { from: `${p}pier`, to: `${p}reef`, via: [[370, 200], [340, 470], [230, 460], [110, 380], [60, 300]] },
    { from: `${p}reef`, to: `${p}cape`, via: [[100, 330], [200, 460]] },
    { from: `${p}cape`, to: `${p}wharf`, via: [[230, 450], [170, 420]] },
  ],
  crossing: { tasks: 1, art: seascape(2000, 'crossing', '', ['#1D4657', '#B98A86', '#2C6C7C']), front: waves(2000, '#2C6C7C') },
});

// ---------------------------------------------------------------- Stücke

const PIECES: [id: string, name: string, kind: string, body: string][] = [
  ['rope', 'Coil of rope', 'ground', '<ellipse cx="50" cy="88" rx="36" ry="10" fill="#C9A36B"/><ellipse cx="50" cy="78" rx="30" ry="9" fill="#DDBB85"/>'],
  ['crate', 'Orange crate', 'ground', rect(18, 46, 64, 52, '#A9743F') + '<circle cx="36" cy="44" r="11" fill="#E8894A"/><circle cx="58" cy="42" r="11" fill="#E8894A"/>'],
  ['lantern', 'Bow lantern', 'bow', rect(40, 50, 20, 46, '#7A4A2E') + '<circle cx="50" cy="40" r="16" fill="#F7D07A"/>'],
  ['bunting', 'String of flags', 'railing', line('M6 40Q50 66 94 40', LIGHT, 4) + path('M20 48l12 4-8 18zM46 56h12l-6 18zM70 52l12-5-3 20z', '#C9543A')],
  ['pennant', 'Pennant', 'flag', line('M20 4V98', WOOD, 6) + path('M22 10L92 28 22 46z', '#3E8B9A')],
  ['bunk', 'Narrow bunk', 'bunk', rect(4, 62, 92, 34, '#A9743F', ' rx="5"') + rect(8, 54, 84, 18, '#3E8B9A', ' rx="7"') + rect(10, 46, 28, 14, CLOTH, ' rx="6"')],
  ['stove', 'Little stove', 'galley', rect(12, 40, 76, 58, '#5E6B70', ' rx="5"') + rect(24, 56, 52, 30, '#F2A25A') + rect(28, 24, 30, 16, '#C9543A')],
  ['table', 'Folding table', 'dinette', rect(10, 58, 80, 8, LIGHT) + rect(46, 66, 8, 32, WOOD) + '<circle cx="36" cy="51" r="7" fill="#3E8B9A"/><circle cx="62" cy="52" r="5.500" fill="#D8808C"/>'],
  ['bed', 'Wide bed', 'bed', rect(2, 58, 96, 38, '#A9743F', ' rx="5"') + rect(4, 46, 92, 24, '#D8808C', ' rx="8"') + rect(8, 36, 30, 16, CLOTH, ' rx="6"') + rect(42, 38, 26, 14, CLOTH, ' rx="6"')],
  ['hanging-lamp', 'Swinging lamp', 'lamp', line('M50 0V40', LIGHT, 4) + path('M26 66Q50 22 74 66z', '#C9543A') + '<circle cx="50" cy="70" r="10" fill="#FFE2A0"/>'],
  ['books', 'Row of books', 'shelf', rect(16, 44, 14, 54, '#3E8B9A') + rect(32, 52, 12, 46, '#D8808C') + rect(46, 40, 14, 58, '#C9A36B') + rect(62, 56, 20, 42, '#5E8B66')],
  ['shell', 'Big shell', 'shelf', path('M50 98Q8 90 18 60T50 40T82 60T50 98z', '#F0CDB4')],
  ['chart', 'Old sea chart', 'wall', rect(8, 24, 84, 62, '#EAD9B0') + line('M18 70Q40 40 60 58T86 36', '#C9543A', 3)],
];

const piece = ([id, name, kind, body]: (typeof PIECES)[number]): Piece => ({ id: `${p}${id}`, name, fits: [kind], art: drawing(100, body, 100) });

// ---------------------------------------------------------------- das Kapitel

const OPENING_TEXT = 'A small boat lies at the pier. It only exists for testing, but it does not mind. Somebody has put a rope on board, and somebody else has already lost it. You two take the oars and look at each other. It is time to go.';

/** `questions`, `shares`: die Aufgaben der Antwortarten und Notizen aus test-chapter.ts (ihre ids ohne Präfix). */
export function testVoyage(first: Chapter, number: number, questions: KnowMeTask[], shares: ShareTask[]): Chapter {
  const script = filmFileSchema.parse(testFilm);
  const film = (id: string, title: string, when: FilmScript['when']): FilmScript => ({ ...script, id: `${p}${id}`, title, when });
  const own = <T extends Task>(task: T): T => ({ ...task, id: `${p}${task.id}` });

  const course: KnowMeTask = { id: `${p}knowme-course`, type: 'knowme', question: 'Where do we go next?', answer: { kind: 'choice', options: ['Test Island', 'Test Reef'] } };
  const [who] = questions;
  const [photo, note] = shares;
  if (!who || !photo || !note) throw new Error('Der Seereise fehlen Aufgaben');
  const tasks: Task[] = [own(who), course, own(photo), own(note), ...first.tasks.slice(0, 8).map(own)];
  const milestones = [2, 4, 6, 10, 12];
  const scenes = first.story.slice(0, milestones.length);
  // Das Dekostück am letzten Halt passt nur auf einen Platz, den es erst mit der letzten Größe gibt.
  const pennant = piece(PIECES.find(([id]) => id === 'pennant')!);

  return {
    number,
    kind: 'trip',
    title: 'Test Voyage',
    titleVi: VOYAGE_TERM,
    rooms,
    taskOrder: tasks.map((task) => task.id),
    milestones,
    build: { ...first.build, every: 3 },
    tasks,
    story: milestones.map((milestone, i) => ({ ...scenes[i]!, id: `${p}${scenes[i]!.id}`, milestone })),
    pieces: [...PIECES.filter(([id]) => id !== 'pennant').map(piece), { ...pennant, milestone: 12 }],
    coupons: [2, 4, 6, 10].map((milestone) => ({ id: `${p}fixed-${milestone}`, milestone, from: 'a' as const, to: 'b' as const, text: 'A small surprise at sea' })),
    opening: {
      text: OPENING_TEXT,
      button: 'Cast off',
      art: drawing(440, rect(0, 330, 440, 190, '#2F7C86') + rect(0, 360, 90, 14, '#8A5B36') + rect(30, 374, 12, 90, '#5A3A22'), 520),
      front: drawing(440, `<g transform="translate(110 128) scale(.56)">${mast(222, 180, 384)}${rooms.filter((room) => room.view === 'deck' && !room.from).map((room, i) => `<g transform="translate(${i * 200} 0)">${room.art.body}</g>`).join('')}</g>`, 520),
    },
    route: route(course.id, `${p}${note.id}`, scenes[1]!.text),
    boat,
    films: [
      film('film-opening', 'Casting off', { at: 'opening' }),
      film('film-island', 'The Turn', { at: 'arrive', stop: `${p}island` }),
      film('film-reef', 'The Other Turn', { at: 'arrive', stop: `${p}reef` }),
      film('film-room', 'One More Room', { at: 'milestone', milestone: 4 }),
      film('film-cape', 'Two Bottles', { at: 'arrive', stop: `${p}cape` }),
    ],
  };
}
