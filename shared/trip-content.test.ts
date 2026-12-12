// Inhalte einer Reise (Phase 10): Route, Karten, Halte und Landschaften – was checkContent und checkComplete
// zusätzlich verlangen, und dass der Worker davon nichts bekommt.
import { describe, expect, it } from 'vitest';
import generatedNext from '../generated-next/content.json';
import generated from '../generated/content.json';
import { TRIP_PREFIX } from '../scripts/test-chapter.ts';
import { type Chapter, checkComplete, checkContent, type Content, parseSvg, stopFileSchema, toRulesContent, type TripChapter } from './content-schema.ts';

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const art = (viewBox: string, id: string) => ({ viewBox, body: `<rect id="${id}-r" width="10" height="10"/>` });

/** Eine kleine, stimmige Reise: zwei Räume (100 + 50 hoch), Norden – Meer mit Schiff – Süden, je ein Halt. */
function sample(): Content & { chapters: [TripChapter] } {
  const stop = (id: string, map: string) => ({
    id,
    name: id === 'harbour' ? 'Harbour' : 'Bay',
    region: 'Somewhere',
    map,
    x: 100,
    y: 100,
    label: 'right' as const,
    postcard: { crop: { x: 0, y: 0, width: 150, height: 100 }, text: words(20) },
    art: art('0 0 1200 150', id),
  });
  const chapter: TripChapter = {
    number: 1,
    kind: 'trip',
    title: 'Away',
    titleVi: 'Một',
    taskOrder: ['t1', 't2'],
    milestones: [1, 2],
    build: { offerSize: 3, firstChooser: 'a', every: 2 },
    rooms: [
      { id: 'van', name: 'Van', art: art('0 0 400 100', 'van'), spots: [{ id: 'van-1', kind: 'floor', x: 100, y: 90, size: 50 }] },
      { id: 'camp', name: 'Camp', outdoor: true, art: art('0 0 400 50', 'camp'), spots: [{ id: 'camp-1', kind: 'ground', x: 100, y: 45, size: 44 }] },
    ],
    tasks: [
      { id: 't1', type: 'reallife', title: 'T', text: 'Do it.', doer: 'both' },
      { id: 't2', type: 'reallife', title: 'U', text: 'Do it again.', doer: 'both' },
    ],
    story: [
      { id: 's1', milestone: 1, title: 'S', text: words(60) },
      { id: 's2', milestone: 2, title: 'S', text: words(60) },
    ],
    pieces: [{ id: 'chair', name: 'Chair', fits: ['floor'], art: art('0 0 100 100', 'chair') }],
    coupons: [
      { id: 'c1', milestone: 1, from: 'a', to: 'b', text: 'Tea' },
      { id: 'c2', milestone: 2, from: 'b', to: 'a', text: 'Cake' },
    ],
    route: {
      maps: [
        { id: 'north', name: 'North', art: art('0 0 400 200', 'north') },
        { id: 'sea', name: 'Sea', ferry: { from: { x: 40, y: 50 }, to: { x: 360, y: 50 }, size: 40 }, art: art('0 0 400 60', 'sea'), ferryArt: art('0 0 100 100', 'sea-ferry') },
        { id: 'south', name: 'South', art: art('0 0 400 200', 'south') },
      ],
      stops: [stop('harbour', 'north'), stop('bay', 'south')],
    },
  };
  return { chapters: [chapter], viTerms: [{ term: 'Một', meaning: 'one', where: ['x'] }] };
}

const problems = (content: Content) => [...checkContent(content), ...checkComplete(content)];
const trip = (content: Content) => content.chapters[0] as TripChapter;

describe('Reise im Inhalt', () => {
  it('findet in der stimmigen Reise nichts', () => {
    expect(problems(sample())).toEqual([]);
  });

  it('eine Reise braucht eine Route, ein Haus darf keine haben', () => {
    const without = sample();
    delete (without.chapters[0] as Chapter).route;
    expect(problems(without).join('\n')).toMatch(/Reise braucht route\.json/);
    const house = sample();
    (house.chapters[0] as Chapter).kind = 'house';
    expect(problems(house).join('\n')).toMatch(/Haus hat keine Route/);
  });

  it('je Meilenstein endet ein Halt, der letzte mit der letzten Aufgabe', () => {
    const fewer = sample();
    trip(fewer).route.stops.pop();
    expect(problems(fewer).join('\n')).toMatch(/1 Halte, aber 2 Meilensteine/);
    const early = sample();
    trip(early).taskOrder.push('t3');
    trip(early).tasks.push({ id: 't3', type: 'reallife', title: 'V', text: 'Once more.', doer: 'both' });
    expect(problems(early).join('\n')).toMatch(/letzte Meilenstein muss die letzte Aufgabe sein \(3\)/);
  });

  it('Bus-Räume sind gleich breit und mindestens 400, jede Landschaft so hoch wie alle Räume zusammen', () => {
    const narrow = sample();
    trip(narrow).rooms = trip(narrow).rooms.map((room) => ({ ...room, art: art(room.art.viewBox.replace(' 400 ', ' 300 '), room.id) }));
    expect(problems(narrow).join('\n')).toMatch(/der Bus ist schmaler als 400/);
    const uneven = sample();
    trip(uneven).rooms[1]!.art = art('0 0 800 50', 'camp');
    expect(problems(uneven).join('\n')).toMatch(/Raum "camp" braucht die viewBox 0 0 400 <Höhe> – alle Bus-Räume sind gleich breit/);
    const low = sample();
    trip(low).route.stops[1]!.art = art('0 0 1200 140', 'bay');
    expect(problems(low).join('\n')).toMatch(/Halt "bay": die Landschaft braucht die viewBox 0 0 1200 150/);
  });

  it('ein langer Bus zum Wischen: alle Räume gleich breit, die Landschaft 800 breiter als er', () => {
    const long = sample();
    trip(long).rooms = trip(long).rooms.map((room) => ({ ...room, art: art(room.art.viewBox.replace(' 400 ', ' 800 '), room.id) }));
    expect(problems(long).join('\n')).toMatch(/Halt "harbour": die Landschaft braucht die viewBox 0 0 1600 150/);
    for (const stop of trip(long).route.stops) stop.art = art('0 0 1600 150', stop.id);
    expect(problems(long)).toEqual([]);
  });

  it('der Postkarten-Ausschnitt ist 3:2 und liegt in der Landschaft', () => {
    const square = sample();
    trip(square).route.stops[0]!.postcard.crop = { x: 0, y: 0, width: 100, height: 100 };
    expect(problems(square).join('\n')).toMatch(/Halt "harbour": Postkarten-Ausschnitt ist nicht 3:2/);
    const outside = sample();
    trip(outside).route.stops[0]!.postcard.crop = { x: 1100, y: 0, width: 150, height: 100 };
    expect(problems(outside).join('\n')).toMatch(/Halt "harbour": Postkarten-Ausschnitt liegt nicht in der Landschaft/);
  });

  it('Halte liegen auf einer Karte der Route, weg vom Rand und nicht zu nah beieinander', () => {
    const edge = sample();
    trip(edge).route.stops[0]!.x = 10;
    expect(problems(edge).join('\n')).toMatch(/Halt "harbour": liegt weniger als 27 vom Rand/);
    const close = sample();
    const extra = { ...trip(close).route.stops[0]!, id: 'pier', x: 130, y: 110, art: art('0 0 1200 150', 'pier') };
    trip(close).route.stops.splice(1, 0, extra);
    trip(close).milestones = [1, 2, 3];
    expect(problems(close).join('\n')).toMatch(/Halt "harbour": liegt näher als 53 an "pier"/);
    const unknown = sample();
    trip(unknown).route.stops[1]!.map = 'moon';
    expect(problems(unknown).join('\n')).toMatch(/Halt "bay": Karte "moon" steht nicht in route\.json/);
    const wet = sample();
    trip(wet).route.stops[1]!.map = 'sea';
    trip(wet).route.stops[1]!.y = 30;
    expect(problems(wet).join('\n')).toMatch(/Halt "bay": liegt auf dem Meeresband "sea"/);
  });

  it('zwischen zwei Karten liegt genau ein Meeresband mit Schiff', () => {
    const noSea = sample();
    trip(noSea).route.maps.splice(1, 1);
    expect(problems(noSea).join('\n')).toMatch(/zwischen "north" und "south" liegt nicht genau ein Meeresband/);
    const noShip = sample();
    delete trip(noShip).route.maps[1]!.ferryArt;
    expect(problems(noShip).join('\n')).toMatch(/Karte "sea" hat ein Schiff, aber sea\.ferry\.svg fehlt/);
    const adrift = sample();
    trip(adrift).route.maps[1]!.ferry!.to = { x: 450, y: 50 };
    expect(problems(adrift).join('\n')).toMatch(/Schiff auf "sea" liegt bei to außerhalb der Karte/);
    const empty = sample();
    trip(empty).route.maps.push({ id: 'east', name: 'East', art: art('0 0 400 200', 'east') });
    expect(problems(empty).join('\n')).toMatch(/auf Karte "east" liegt kein Halt/);
  });

  it('ids in Landschaft, Karte und Schiff beginnen mit ihrer Datei – das Schiff hat seine eigenen', () => {
    const content = sample();
    trip(content).route.stops[0]!.art = art('0 0 1200 150', 'bay');
    trip(content).route.maps[1]!.art = art('0 0 400 60', 'sea-ferry');
    trip(content).route.maps[1]!.ferryArt = art('0 0 100 100', 'sea');
    const found = problems(content).join('\n');
    expect(found).toMatch(/Landschaft von Halt "harbour": id "bay-r" beginnt nicht mit "harbour-"/);
    expect(found).toMatch(/Zeichnung der Karte "sea": id "sea-ferry-r" beginnt mit "sea-ferry-"/);
    expect(found).toMatch(/Zeichnung des Schiffs auf "sea": id "sea-r" beginnt nicht mit "sea-ferry-"/);
  });

  it('Vietnamesisches in Namen und Postkarten steht in der Begriffsliste, Halt-ids sind über Kapitel eindeutig', () => {
    const content = sample();
    trip(content).route.stops[1]!.name = 'Đà Nẵng';
    trip(content).route.stops[1]!.postcard.text = `${words(14)} Hội`;
    const found = problems(content).join('\n');
    expect(found).toMatch(/das Wort "đà" steht in keinem Begriff/);
    expect(found).toMatch(/das Wort "hội" steht in keinem Begriff/);

    const two = sample();
    const second = { ...structuredClone(trip(two)), number: 2 };
    second.tasks = second.tasks.map((t) => ({ ...t, id: `${t.id}-2` }));
    second.taskOrder = second.tasks.map((t) => t.id);
    second.story = second.story.map((s) => ({ ...s, id: `${s.id}-2` }));
    second.coupons = second.coupons.map((c) => ({ ...c, id: `${c.id}-2` }));
    second.pieces = [];
    second.rooms = second.rooms.map((r) => ({ ...r, id: `${r.id}2`, art: art(r.art.viewBox, `${r.id}2`), spots: r.spots.map((s) => ({ ...s, id: `${r.id}2-${s.id}` })) }));
    second.route.maps = second.route.maps.map((m) => ({ ...m, id: `${m.id}2`, art: art(m.art.viewBox, `${m.id}2`), ...(m.ferryArt ? { ferryArt: art('0 0 100 100', `${m.id}2-ferry`) } : {}) }));
    second.route.stops = second.route.stops.map((s) => ({ ...s, map: `${s.map}2` }));
    expect(checkContent({ ...two, chapters: [trip(two), second] }).join('\n')).toMatch(/Halt "harbour" kommt in mehr als einem Kapitel vor/);
  });

  it('eine Karte oder ein Halt, die route.json doppelt nennt, werden gemeldet', () => {
    const maps = sample();
    const [north, sea, south] = trip(maps).route.maps;
    trip(maps).route.maps = [north!, north!, sea!, south!];
    expect(problems(maps)).toContain('Kapitel 1: Karte "north" steht mehrfach in route.json');

    const stops = sample();
    const [harbour, bay] = trip(stops).route.stops;
    trip(stops).route.stops = [harbour!, harbour!, bay!];
    expect(problems(stops)).toContain('Kapitel 1: Halt "harbour" steht mehrfach in route.json');
    // Die stimmige Reise meldet weder das eine noch das andere.
    expect(problems(sample()).join('\n')).not.toMatch(/steht mehrfach/);
  });

  it('eine Karten-id in zwei Kapiteln wird gemeldet, auch wenn sonst alle ids verschieden sind', () => {
    const two = sample();
    const second = { ...structuredClone(trip(two)), number: 2 };
    second.tasks = second.tasks.map((t) => ({ ...t, id: `${t.id}-2` }));
    second.taskOrder = second.tasks.map((t) => t.id);
    second.story = second.story.map((s) => ({ ...s, id: `${s.id}-2` }));
    second.coupons = second.coupons.map((c) => ({ ...c, id: `${c.id}-2` }));
    second.pieces = [];
    second.rooms = second.rooms.map((r) => ({ ...r, id: `${r.id}2`, art: art(r.art.viewBox, `${r.id}2`), spots: r.spots.map((s) => ({ ...s, id: `${r.id}2-${s.id}` })) }));
    // Nur die Halte bekommen neue ids; die Karten behalten ihre – genau das ist hier der Fehler.
    second.route.stops = second.route.stops.map((s) => ({ ...s, id: `${s.id}2`, art: art(s.art.viewBox, `${s.id}2`) }));
    const found = checkContent({ ...two, chapters: [trip(two), second] });
    expect(found).toContain('Karte "north" kommt in mehr als einem Kapitel vor');
    expect(found).toContain('Karte "sea" kommt in mehr als einem Kapitel vor');
    expect(found.join('\n')).not.toMatch(/Halt ".*" kommt in mehr als einem Kapitel vor/);
  });

  it.each([
    ['zu breit', '0 0 800 200'],
    ['zu schmal', '0 0 300 200'],
    ['mit verschobenem Ursprung in x', '10 0 400 200'],
    ['mit verschobenem Ursprung in y', '0 10 400 200'],
  ])('eine Karte %s (viewBox "%s") wird abgelehnt', (_name, viewBox) => {
    const content = sample();
    trip(content).route.maps[0]!.art = art(viewBox, 'north');
    expect(problems(content).join('\n')).toContain('Karte "north" braucht die viewBox 0 0 400 <Höhe>');
    // Eine Karte mit anderer Höhe ist dagegen in Ordnung.
    const tall = sample();
    trip(tall).route.maps[0]!.art = art('0 0 400 300', 'north');
    expect(problems(tall).join('\n')).not.toContain('braucht die viewBox 0 0 400 <Höhe>');
  });

  // Grenzen genau: 27 vom Rand und 53 Abstand gelten noch (44 px Tippfläche bei 335 px Kartenbreite), knapp darunter nicht.
  describe('Grenzen der Halte auf der Karte', () => {
    /** Die stimmige Reise mit drittem Halt "pier" auf der Karte "north" (Karte 400 × 200, "harbour" bei 100/100). */
    function withPier(x: number, y: number): Content {
      const content = sample();
      const chapter = trip(content);
      chapter.taskOrder.push('t3');
      chapter.tasks.push({ id: 't3', type: 'reallife', title: 'V', text: 'Once more.', doer: 'both' });
      chapter.milestones = [1, 2, 3];
      chapter.story.push({ id: 's3', milestone: 3, title: 'S', text: words(60) });
      chapter.coupons.push({ id: 'c3', milestone: 3, from: 'a', to: 'b', text: 'Walk' });
      const harbour = chapter.route.stops[0]!;
      chapter.route.stops.splice(1, 0, { ...harbour, id: 'pier', x, y, art: art('0 0 1200 150', 'pier') });
      return content;
    }

    it('zwei Halte genau 53 auseinander werden angenommen, 52,9 abgelehnt – waagerecht, senkrecht und schräg', () => {
      expect(problems(withPier(153, 100))).toEqual([]);
      expect(problems(withPier(100, 153))).toEqual([]);
      expect(problems(withPier(128, 145))).toEqual([]); // 28² + 45² = 53²: schräg genau 53
      expect(problems(withPier(152.9, 100)).join('\n')).toContain('Halt "harbour": liegt näher als 53 an "pier"');
      expect(problems(withPier(100, 152.9)).join('\n')).toContain('Halt "harbour": liegt näher als 53 an "pier"');
      expect(problems(withPier(128, 144.9)).join('\n')).toContain('Halt "harbour": liegt näher als 53 an "pier"');
    });

    it.each([
      ['links', 27, 100, 26.9, 100],
      ['rechts', 373, 100, 373.1, 100],
      ['oben', 100, 27, 100, 26.9],
      ['unten', 100, 173, 100, 173.1],
    ])('ein Halt genau 27 vom Rand (%s) wird angenommen, knapp davor abgelehnt', (_side, okX, okY, badX, badY) => {
      const at = (x: number, y: number) => {
        const content = sample();
        Object.assign(trip(content).route.stops[0]!, { x, y });
        return problems(content);
      };
      expect(at(okX, okY)).toEqual([]);
      expect(at(badX, badY).join('\n')).toContain('Halt "harbour": liegt weniger als 27 vom Rand der Karte entfernt oder außerhalb');
    });
  });

  it('eine Reise hat kein Dach', () => {
    const content = sample();
    trip(content).roof = art('0 0 400 100', 'roof');
    expect(problems(content).join('\n')).toMatch(/eine Reise hat kein Dach/);
  });

  it('eine Postkarte braucht 15–45 Wörter', () => {
    const { art: _art, ...file } = sample().chapters[0].route.stops[0]!;
    expect(stopFileSchema.safeParse(file).success).toBe(true);
    expect(stopFileSchema.safeParse({ ...file, postcard: { ...file.postcard, text: words(14) } }).success).toBe(false);
    expect(stopFileSchema.safeParse({ ...file, postcard: { ...file.postcard, text: words(46) } }).success).toBe(false);
  });

  it('der Worker bekommt keine Route, nur die Bauzug-Einstellung', () => {
    const rules = toRulesContent(sample());
    expect(rules.chapters[0]).not.toHaveProperty('route');
    expect(rules.chapters[0]?.build.every).toBe(2);
    expect(JSON.stringify(rules)).not.toMatch(/harbour|north|ferry/);
  });
});

describe('parseSvg nach den Gestaltungsvorgaben', () => {
  it('lehnt SVG-Filter und Schrift in Zeichnungen ab', () => {
    expect(parseSvg('<svg viewBox="0 0 1 1"><filter id="a"/><rect/></svg>')).toBe('enthält einen SVG-Filter');
    expect(parseSvg('<svg viewBox="0 0 1 1"><text>Hamburg</text></svg>')).toBe('enthält Text – Namen schreibt die App');
    expect(parseSvg('<svg viewBox="0 0 1 1"><textPath/></svg>')).toBe('enthält Text – Namen schreibt die App');
  });
});

/** Was der Bus für die Plätze braucht: Räume mit ihren Plätzen und die Stücke der Reise – gleich für die echte Reise und die Test-Reise. */
interface BusData {
  rooms: { id: string; outdoor?: boolean; spots: { id: string; kind: string }[] }[];
  pieces: { id: string; fits: string[] }[];
}

/** Prüft die drei Bus-Räume (innen, Dach, Markise) und dass Plätze und Stücke zueinander passen. */
function checkBus({ rooms, pieces }: BusData) {
  const room = (id: string) => {
    const found = rooms.filter((r) => r.id === id || r.id.endsWith(`-${id}`));
    expect(found, `Raum ${id}`).toHaveLength(1);
    return found[0]!;
  };
  const kindsOf = (r: BusData['rooms'][number]) => [...new Set(r.spots.map((s) => s.kind))].sort();
  const inside = room('bus-inside');
  const roof = room('bus-roof');
  const camp = room('bus-camp');

  // Drei Räume, jeder mit Plätzen; die Markise steht draußen.
  expect(rooms).toHaveLength(3);
  for (const r of [inside, roof, camp]) expect(r.spots.length, r.id).toBeGreaterThan(0);
  expect(camp.outdoor).toBe(true);
  // Der Innenraum beginnt als leere Hülle: Sitzecke, Küche, Bett, Bettzeug, Gardinen und Lampen sind Stücke, die das Paar freispielt.
  const perKind = (r: BusData['rooms'][number]) => Object.fromEntries(kindsOf(r).map((kind) => [kind, r.spots.filter((s) => s.kind === kind).length]));
  expect(perKind(inside)).toEqual({ bed: 1, bunk: 1, ceiling: 3, curtain: 3, kitchen: 1, seating: 1, surface: 4, wall: 3 });
  expect(kindsOf(roof)).toEqual(['roof']);
  expect(kindsOf(camp)).toEqual(['awning', 'ground']);

  // Jedes Stück passt auf mindestens eine Platzart, die der Bus hat; und jede Platzart hat ein Stück, das auf sie passt.
  const available = new Set(rooms.flatMap(kindsOf));
  expect(pieces.length).toBeGreaterThan(0);
  for (const piece of pieces) expect(piece.fits.some((kind) => available.has(kind)), `Stück ${piece.id} (${piece.fits.join('/')})`).toBe(true);
  for (const kind of available) expect(pieces.some((p) => p.fits.includes(kind)), `Platzart ${kind}`).toBe(true);
  // Dach und Markise bekommen etwas, das nur dorthin gehört.
  expect(pieces.some((p) => p.fits.every((kind) => kind === 'roof'))).toBe(true);
  expect(pieces.some((p) => p.fits.every((kind) => kind === 'awning'))).toBe(true);
}

describe('Bus der Reise: Plätze innen, auf dem Dach und unter der Markise (P10-06)', () => {
  it('in Kapitel 2 (content/chapter-2) hat jeder der drei Bus-Räume Plätze, und jedes Stück passt auf einen davon', () => {
    const chapter = (generated as unknown as Content).chapters.find((c) => c.kind === 'trip');
    expect(chapter?.number).toBe(2);
    expect(chapter!.rooms.map((r) => r.id).sort()).toEqual(['bus-camp', 'bus-inside', 'bus-roof']);
    checkBus({ rooms: chapter!.rooms, pieces: chapter!.pieces });
  });

  it('im Testkapitel (ids mit t3-) gilt dasselbe für die Bus-Räume und die Stücke der Reise', () => {
    const chapter = (generatedNext as unknown as Content).chapters.find((c) => c.kind === 'trip' && c.taskOrder.every((id) => id.startsWith(TRIP_PREFIX)));
    expect(chapter, 'Test-Reise').toBeDefined();
    // Bus und Halte stammen aus der echten Reise (Kapitel 2), die Stücke teils aus Kapitel 1 (ebenfalls mit t3-); geprüft werden alle, die die Reise anbietet.
    const real = (generated as unknown as Content).chapters.find((c) => c.kind === 'trip')!;
    expect(chapter!.rooms.map((r) => r.id.slice(TRIP_PREFIX.length))).toEqual(real.rooms.map((r) => r.id));
    expect(chapter!.rooms.map((r) => r.spots.length)).toEqual(real.rooms.map((r) => r.spots.length));
    expect(chapter!.route?.stops.map((stop) => stop.id.slice(TRIP_PREFIX.length))).toEqual(real.route?.stops.map((stop) => stop.id));
    checkBus({ rooms: chapter!.rooms, pieces: chapter!.pieces });
  });
});
