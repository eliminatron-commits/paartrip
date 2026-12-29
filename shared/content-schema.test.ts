import { describe, expect, it } from 'vitest';
import generated from '../generated/content.json';
import { COURSE, VOYAGE } from '../scripts/voyage-journey.ts';
import {
  checkComplete,
  checkContent,
  type Content,
  contentSchema,
  fixedCouponSchema,
  openingFileSchema,
  parseSvg,
  pieceFileSchema,
  storySceneSchema,
  taskSchema,
  toRulesContent,
} from './content-schema.ts';

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

/** Kleines, in sich stimmiges Kapitel als Ausgangspunkt für die Bezugsprüfungen. */
function sample(): Content {
  const art = { viewBox: '0 0 10 10', body: '<rect width="10" height="10"/>' };
  return {
    chapters: [
      {
        number: 1,
        kind: 'house',
        title: 'One',
        titleVi: 'Một',
        taskOrder: ['t1'],
        milestones: [1, 2],
        build: { offerSize: 3, firstChooser: 'a' },
        rooms: [{ id: 'room', name: 'Room', art, spots: [{ id: 'room-1', kind: 'floor', x: 1, y: 2, size: 3 }] }],
        tasks: [{ id: 't1', type: 'reallife', title: 'T', text: 'Do it.', doer: 'both' }],
        story: [{ id: 's1', milestone: 1, title: 'S', text: words(60) }],
        pieces: [{ id: 'chair', name: 'Chair', nameVi: 'Ghế', fits: ['floor'], art }],
        coupons: [{ id: 'c1', milestone: 2, from: 'a', to: 'b', text: 'Tea' }],
      },
    ],
    viTerms: [
      { term: 'Một', meaning: 'one', where: ['chapter-1/chapter.json'] },
      { term: 'Ghế', meaning: 'chair', where: ['chapter-1/pieces/chair.json'] },
    ],
  };
}

describe('Inhaltsdateien im Repo', () => {
  it('das gebaute Bündel besteht Schema und Bezugsprüfung', () => {
    const content = contentSchema.parse(generated);
    expect(checkContent(content)).toEqual([]);
  });
});

describe('Aufgaben-Schema', () => {
  const puzzle = {
    id: 'lock',
    type: 'puzzle',
    kind: 'split-code',
    variant: 1,
    title: 'Lock',
    lead: 'a',
    data: {
      row: ['leaf', 'sun', 'star', 'moon'],
      code: [
        { pick: 'place', n: 1 },
        { pick: 'left-of', of: 'star' },
        { pick: 'from-end', n: 1 },
        { pick: 'place', n: 2 },
      ],
    },
  };

  it('nimmt die drei Aufgabentypen an', () => {
    expect(taskSchema.safeParse(puzzle).success).toBe(true);
    expect(
      taskSchema.safeParse({ id: 'q', type: 'knowme', question: 'Tea or coffee?', answer: { kind: 'choice', options: ['Tea', 'Coffee'] } })
        .success,
    ).toBe(true);
    expect(taskSchema.safeParse({ id: 'r', type: 'reallife', title: 'T', text: 'Call.', doer: 'a' }).success).toBe(true);
  });

  it('Notiz oder Foto: nimmt beide Arten mit jedem Beitragenden an und lehnt Unstimmiges ab', () => {
    const share = (patch: Record<string, unknown>) => taskSchema.safeParse({ id: 's', type: 'share', kind: 'photo', doer: 'both', title: 'T', prompt: 'P', ...patch }).success;
    for (const kind of ['photo', 'note']) for (const doer of ['a', 'b', 'both']) expect(share({ kind, doer }), `${kind}/${doer}`).toBe(true);
    expect(share({ kind: 'video' })).toBe(false);
    expect(share({ doer: 'c' })).toBe(false);
    expect(share({ prompt: undefined })).toBe(false);
    expect(share({ title: undefined })).toBe(false);
    expect(share({ maxLength: 10 })).toBe(false);
  });

  it('Frageformate: nimmt jede Antwortart an und lehnt Unstimmiges ab', () => {
    const q = (answer: unknown) => taskSchema.safeParse({ id: 'q', type: 'knowme', question: 'Q?', answer }).success;
    expect(q({ kind: 'text', maxLength: 60 })).toBe(true);
    expect(q({ kind: 'sentence', maxLength: 60 })).toBe(true);
    expect(q({ kind: 'who' })).toBe(true);
    expect(q({ kind: 'scale', low: 'Not at all', high: 'Very much' })).toBe(true);
    expect(q({ kind: 'rank', items: ['A', 'B', 'C', 'D'] })).toBe(true);
    // Rangliste: genau vier, alle verschieden. Skala: beide Enden beschriftet. Keine fremden Felder.
    expect(q({ kind: 'rank', items: ['A', 'B', 'C'] })).toBe(false);
    expect(q({ kind: 'rank', items: ['A', 'B', 'C', 'D', 'E'] })).toBe(false);
    expect(q({ kind: 'rank', items: ['A', 'B', 'C', 'A'] })).toBe(false);
    expect(q({ kind: 'scale', low: 'Low' })).toBe(false);
    expect(q({ kind: 'who', options: ['Me', 'You'] })).toBe(false);
    expect(q({ kind: 'sentence', maxLength: 5 })).toBe(false);
    expect(q({ kind: 'choice', options: ['Only one'] })).toBe(false);
    expect(q({ kind: 'poll' })).toBe(false);
  });

  it('lehnt ein unbekanntes Symbol ab', () => {
    const broken = { ...puzzle, data: { ...puzzle.data, row: ['leaf', 'sun', 'star', 'comet'] } };
    expect(taskSchema.safeParse(broken).success).toBe(false);
  });

  it('lehnt Rätseldaten ab, die sich widersprechen, und nennt den Grund', () => {
    // Links vom ersten Symbol der Reihe steht nichts: Die Regel zeigt ins Leere.
    const broken = { ...puzzle, data: { ...puzzle.data, code: [...puzzle.data.code, { pick: 'left-of', of: 'leaf' }] } };
    const result = taskSchema.safeParse(broken);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('zeigt in dieser Reihe auf kein Symbol');
  });

  it('lehnt ein Rätsel ab, das sich ohne Partner lösen ließe', () => {
    // Die Reihe steht so da, wie das Schloss die Symbole ohnehin zeigt.
    const guessable = { ...puzzle, data: { ...puzzle.data, row: ['sun', 'moon', 'star', 'leaf'] } };
    const result = taskSchema.safeParse(guessable);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('ohne Partner lösbar');
  });

  it('lehnt unbekannte Felder und Typen ab', () => {
    expect(taskSchema.safeParse({ ...puzzle, extra: true }).success).toBe(false);
    expect(taskSchema.safeParse({ id: 'x', type: 'quiz' }).success).toBe(false);
    expect(taskSchema.safeParse({ id: 'Not An Id', type: 'reallife', title: 'T', text: 'x', doer: 'a' }).success).toBe(false);
  });

  it('lehnt Daten ab, die nicht zur Rätselart passen', () => {
    expect(taskSchema.safeParse({ ...puzzle, kind: 'blind-maze' }).success).toBe(false);
  });
});

describe('weitere Schemata', () => {
  it('Story-Szenen brauchen 60–100 Wörter', () => {
    const scene = (n: number) => storySceneSchema.safeParse({ id: 's', milestone: 5, title: 'T', text: words(n) }).success;
    expect(scene(59)).toBe(false);
    expect(scene(60)).toBe(true);
    expect(scene(100)).toBe(true);
    expect(scene(101)).toBe(false);
  });

  it('ein Gutschein geht immer an den anderen', () => {
    expect(fixedCouponSchema.safeParse({ id: 'c', milestone: 10, from: 'a', to: 'a', text: 'x' }).success).toBe(false);
    expect(fixedCouponSchema.safeParse({ id: 'c', milestone: 10, from: 'a', to: 'b', text: 'x' }).success).toBe(true);
  });

  it('ein Stück muss auf mindestens eine Platzart passen', () => {
    expect(pieceFileSchema.safeParse({ id: 'p', name: 'P', fits: [] }).success).toBe(false);
  });
});

describe('parseSvg', () => {
  it('liefert viewBox und Inhalt', () => {
    expect(parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4">\n  <rect width="4" height="4"/>\n</svg>\n')).toEqual({
      viewBox: '0 0 4 4',
      body: '<rect width="4" height="4"/>',
    });
  });

  it('verlangt viewBox und Inhalt', () => {
    expect(parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')).toBeTypeOf('string');
    expect(parseSvg('<svg viewBox="0 0 4 4"></svg>')).toBeTypeOf('string');
    expect(parseSvg('<div>no</div>')).toBeTypeOf('string');
  });

  it('lehnt Skripte, externe Verweise und Rasterbilder ab', () => {
    const wrap = (body: string) => parseSvg(`<svg viewBox="0 0 4 4">${body}</svg>`);
    expect(wrap('<script>alert(1)</script>')).toBeTypeOf('string');
    expect(wrap('<rect onclick="x()"/>')).toBeTypeOf('string');
    expect(wrap('<image href="a.png"/>')).toBeTypeOf('string');
    expect(wrap('<use href="https://example.com/a.svg#x"/>')).toBeTypeOf('string');
    expect(wrap('<rect width="4" height="4"/>')).toBeTypeOf('object');
  });

  // Die Inhalte stehen inline in der Seite: Was der HTML-Parser als Attribut oder Verweis liest, muss abgelehnt werden,
  // auch wenn es nicht wie der Normalfall (Leerzeichen vor dem Attribut, https://) aussieht.
  const wrapped = (body: string) => parseSvg(`<svg viewBox="0 0 4 4">${body}</svg>`);
  const FOREIGN = 'enthält Skript, externe Verweise oder Rasterbilder';
  const OUTSIDE = 'enthält einen Verweis, der nicht in die Zeichnung selbst zeigt';
  const STYLE = 'enthält ein <style>-Element';
  const FILTER = 'enthält einen SVG-Filter';

  it.each([
    ['ein Handler ohne Leerzeichen hinter dem Anführungszeichen', '<rect x="1"onclick="alert(1)"/>', FOREIGN],
    ['ein Handler nach einem Schrägstrich', '<g class="fx-twinkle"/onanimationstart="x()">', FOREIGN],
    ['ein <img>-Element', '<img src="x">', FOREIGN],
    ['ein Verweis ohne Schema (//host)', '<use href="//example.com/a.svg#b"/>', OUTSIDE],
    ['ein xlink:href mit data:-Adresse', '<use xlink:href="data:image/png;base64,AA"/>', OUTSIDE],
    ['ein url() ohne Schema in einer CSS-Eigenschaft', '<rect style="mask-image:url(//example.com/m.png)"/>', OUTSIDE],
    ['ein <style>-Element', '<style>rect{fill:red}</style>', STYLE],
    ['ein Filter als CSS-Eigenschaft', '<rect style="filter:blur(4px)"/>', FILTER],
    ['ein Filter als Attribut', '<rect filter="url(#f)"/>', FILTER],
    ['ein Link-Element <a>', '<a href="#x"><rect width="1" height="1"/></a>', FOREIGN],
  ])('lehnt ab: %s', (_name, body, message) => {
    expect(wrapped(body)).toBe(message);
  });

  it.each([
    ['href auf eine id in der Zeichnung', '<defs><rect id="a-r" width="1" height="1"/></defs><use href="#a-r"/>'],
    ['xlink:href auf eine id in der Zeichnung', '<defs><rect id="a-r" width="1" height="1"/></defs><use xlink:href="#a-r"/>'],
    ['fill mit url(#…) auf einen Verlauf', '<defs><linearGradient id="a-g"><stop offset="0"/></linearGradient></defs><rect fill="url(#a-g)" width="1" height="1"/>'],
    ['ein <metadata>-Element', '<metadata>made by hand</metadata><rect width="1" height="1"/>'],
    ['ein <animate>-Element', '<rect width="1" height="1"><animate attributeName="x" from="0" to="1" dur="1s"/></rect>'],
    ['eine id wie "onion-1", die mit "on" beginnt', '<rect class="fx-twinkle" id="onion-1" width="1" height="1"/>'],
  ])('nimmt an: %s', (_name, body) => {
    expect(wrapped(body)).toEqual({ viewBox: '0 0 4 4', body });
  });
});

describe('checkContent', () => {
  it('findet im stimmigen Beispiel nichts', () => {
    expect(checkContent(contentSchema.parse(sample()))).toEqual([]);
  });

  it('meldet vietnamesische Begriffe, die in vi-terms.json fehlen', () => {
    const content = sample();
    content.viTerms = [];
    const problems = checkContent(content);
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toContain('"Một"');
    expect(problems.join('\n')).toContain('"Ghế"');
  });

  it('meldet Verweise auf unbekannte Meilensteine', () => {
    const content = sample();
    content.chapters[0]!.story[0]!.milestone = 7;
    content.chapters[0]!.coupons[0]!.milestone = 9;
    content.chapters[0]!.pieces[0]!.milestone = 3;
    expect(checkContent(content)).toHaveLength(3);
  });

  it('meldet doppelte Aufgaben und Plätze sowie ungeordnete Meilensteine', () => {
    const content = sample();
    const chapter = content.chapters[0]!;
    chapter.taskOrder = ['t1', 't1'];
    chapter.rooms[0]!.spots.push({ id: 'room-1', kind: 'floor', x: 5, y: 5, size: 3 });
    chapter.milestones = [2, 1];
    expect(checkContent(content)).toHaveLength(3);
  });

  it('meldet Stücke, die auf keinen vorhandenen Platz passen', () => {
    const content = sample();
    content.chapters[0]!.pieces[0]!.fits = ['ceiling'];
    expect(checkContent(content)).toEqual([expect.stringContaining('passt auf keinen Platz')]);
  });

  it('meldet Vietnamesisches mitten im Text, das in keinem Begriff der Liste vorkommt', () => {
    const content = sample();
    const chapter = content.chapters[0]!;
    chapter.tasks = [{ id: 't1', type: 'knowme', question: 'Tea or coffee?', answer: { kind: 'choice', options: ['Cà phê sữa đá', 'Tea'] } }];
    chapter.story[0]!.text = `${words(59)} phở`;
    chapter.pieces[0]!.name = 'Ghế chair';
    // "Ghế" steht in der Liste – auch klein geschrieben und als Teil eines längeren Namens.
    const problems = checkContent(content);
    expect(problems.filter((p) => p.includes('Aufgabe "t1"'))).toHaveLength(4);
    expect(problems.filter((p) => p.includes('Szene "s1"'))).toEqual([expect.stringContaining('"phở"')]);
    expect(problems).toHaveLength(5);

    content.viTerms.push({ term: 'Cà phê sữa đá', meaning: 'iced coffee', where: ['t1'] }, { term: 'Phở', meaning: 'noodle soup', where: ['s1'] });
    expect(checkContent(content)).toEqual([]);
  });

  it('meldet ids in Zeichnungen, die nicht mit der id ihrer Datei beginnen – sie stehen alle inline in einer Seite', () => {
    const content = sample();
    const chapter = content.chapters[0]!;
    const drawn = (...ids: string[]) => ({ viewBox: '0 0 10 10', body: ids.map((id) => `<linearGradient id="${id}"/>`).join('') });
    chapter.pieces[0]!.art = drawn('chair-shadow', 'chair-wood');
    chapter.rooms[0]!.art = drawn('room-wall');
    chapter.rooms[0]!.front = drawn('room-front-dim');
    chapter.roof = drawn('roof-tiles');
    expect(checkContent(content)).toEqual([]);

    chapter.pieces[0]!.art = drawn('chair-shadow', 'shadow');
    chapter.rooms[0]!.art = drawn('room-wall', 'room-front-halo');
    chapter.rooms[0]!.front = drawn('room-dim');
    chapter.roof = drawn('tiles');
    expect(checkContent(content)).toEqual([
      expect.stringContaining('Stück "chair": id "shadow"'),
      expect.stringContaining('Raum "room": id "room-front-halo"'),
      expect.stringContaining('Vordergrund von Raum "room": id "room-dim"'),
      expect.stringContaining('Dachs: id "tiles"'),
    ]);
  });
});

describe('Seereise: Boot, Werft, Kurswahl und Seekarte', () => {
  type Voyage = typeof VOYAGE;
  const viTerms = [{ term: 'Về nhà mình', meaning: 'going home', where: ['x'] }];
  const problems = (change: (voyage: Voyage) => void = () => {}) => {
    const voyage = structuredClone(VOYAGE);
    change(voyage);
    // Nur was die Änderung auslöst: Die Stücke der Testreise nennen keine vietnamesischen Begriffe außer dem Titel.
    return checkContent({ chapters: [voyage], viTerms });
  };
  const room = (voyage: Voyage, id: string) => voyage.rooms.find((r) => r.id === `t5-${id}`)!;

  it('findet in der Test-Seereise nichts', () => {
    expect(problems()).toEqual([]);
    expect(contentSchema.safeParse({ chapters: [VOYAGE], viTerms }).success).toBe(true);
  });

  it.each<[string, (voyage: Voyage) => void, string]>([
    ['ein Rumpfteil ohne Ansicht', (v) => delete room(v, 'stern').view, 'braucht jeder Raum eine Ansicht'],
    ['ein Rumpfteil von anderer Höhe', (v) => (room(v, 'bow').art.viewBox = '0 0 200 600'), 'alle Rumpfteile sind gleich hoch'],
    ['ein Teil, das mitten in einer Größe dazukommt', (v) => (room(v, 'waist').from = 6), 'dort beginnt keine Größe des Boots'],
    ['ein Platz, der mitten in einer Größe dazukommt', (v) => (room(v, 'stern').spots[0]!.from = 7), 'dort beginnt keine Größe des Boots'],
    ['ein Teil nur an Deck: die Ansichten passen nicht aufeinander', (v) => (v.rooms = v.rooms.filter((r) => r.id !== 't5-saloon')), 'an Deck 800 breit, unter Deck 400'],
    ['keine Luke nach unten', (v) => delete room(v, 'stern').hatch, 'in der Ansicht "deck" fehlt eine Luke'],
    ['ein Rigg, das es nicht gibt', (v) => (v.boat.sizes[1]!.rig = 'gone'), 'das Rigg boat/rigs/gone.svg fehlt'],
    ['ein Rigg für eine andere Größe', (v) => (v.boat.sizes[1]!.rig = 'yacht'), 'das Rigg "yacht" braucht die viewBox 0 0 800 620'],
    ['eine Größe, die mitten an einem Halt beginnt', (v) => { v.boat.sizes[2]!.from = 9; for (const r of v.rooms) { if (r.from === 11) r.from = 9; for (const s of r.spots) if (s.from === 11) s.from = 9; } }, 'Boot ab Aufgabe 9: dort beginnt kein Halt'],
    ['eine Größe, die nichts vergrößert', (v) => v.boat.sizes.push({ from: 12, rig: 'yacht' }), 'das Boot wird nicht größer'],
    ['eine Baustelle auf See', (v) => (v.boat.yards[1]!.steps[0]!.from = 7), 'bei Aufgabe 7 ist das Boot noch auf See'],
    ['eine Baustelle, die ihren Hafen verlässt', (v) => (v.boat.yards[1]!.steps[2]!.from = 11), 'die Schritte liegen nicht der Reihe nach an diesem Halt (Aufgaben 7–10)'],
    ['eine Baustelle, nach der das Boot nicht wächst', (v) => (v.boat.yards[0]!.steps[0]!.from = 6), 'nach Aufgabe 6 beginnt keine neue Größe'],
    ['ein Werft-Teil ohne Zeichnung', (v) => (v.boat.parts = v.boat.parts.filter((p) => p.id !== 'tarp')), 'boat/parts/tarp.svg fehlt'],
    ['eine Tafel außerhalb des Bilds', (v) => (v.boat.yards[0]!.steps[0]!.board.x = 900), 'die Tafel hängt außerhalb des Bilds'],
    ['eine Landschaft, die nicht zur Breite des Boots passt', (v) => (v.route.stops[2]!.art.viewBox = '0 0 1200 620'), 'Halt "t5-cape": die Landschaft braucht die viewBox 0 0 1600 620'],
    ['auch die Landschaft der zweiten Insel wird geprüft', (v) => (v.route.forks![0]!.other.art.viewBox = '0 0 1200 620'), 'Halt "t5-reef": die Landschaft braucht die viewBox 0 0 1600 620'],
    ['ein Vordergrund mit falschen Maßen', (v) => (v.route.stops[0]!.front!.viewBox = '0 0 800 620'), 'Halt "t5-pier": der Vordergrund braucht die viewBox 0 0 1200 620'],
    ['eine See, die für das größte Boot zu schmal ist', (v) => (v.route.crossing!.art.viewBox = '0 0 1600 620'), 'crossing.svg braucht die viewBox 0 0 2000 620'],
    ['ein Halt, der ganz auf See läge', (v) => (v.route.crossing!.tasks = 2), 'Aufgaben 1–2 liegen ganz auf See'],
    ['Tage auf See ohne Boot', (v) => delete (v as { boat?: unknown }).boat, 'Tage auf See (crossing) gibt es nur mit einem Boot'],
    ['eine Kurswahl ohne ihre Frage', (v) => (v.route.forks![0]!.question = 'gone'), 'Kurswahl "gone": braucht eine Frage mit genau zwei Antworten'],
    ['eine Kurswahl mit drei Antworten', (v) => { const t = v.tasks.find((x) => x.id === COURSE)!; if (t.type === 'knowme' && t.answer.kind === 'choice') t.answer.options.push('Home'); }, 'braucht eine Frage mit genau zwei Antworten'],
    ['eine Kurswahl, die zu spät käme', (v) => (v.taskOrder = [...v.taskOrder.filter((t) => t !== COURSE).slice(0, 2), COURSE, ...v.taskOrder.filter((t) => t !== COURSE).slice(2)]), 'muss eine Aufgabe des Halts davor sein'],
    ['andere Texte für eine Aufgabe, die nicht zu dem Halt gehört', (v) => (v.route.forks![0]!.other.instead!.tasks = { [v.taskOrder[7]!]: { title: 'X' } }), 'das ist keine Aufgabe dieses Halts'],
    ['andere Texte in einem Feld, das die Aufgabe nicht hat', (v) => (v.route.forks![0]!.other.instead!.tasks = { [v.taskOrder[3]!]: { question: 'X' } }), 'hat kein Feld "question"'],
    ['andere Texte an einem Halt, der nicht zur Wahl steht', (v) => (v.route.stops[3]!.instead = {}), 'andere Texte (instead) hat nur ein Halt, der zur Wahl steht'],
    ['ein Wegpunkt außerhalb der Karte', (v) => v.route.ways![0]!.via.push([500, 10]), 'Wegpunkt 500, 10 liegt außerhalb der Karte'],
    ['ein Weg, der einen Halt überspringt', (v) => (v.route.ways![0]!.to = 't5-cape'), 'das sind keine zwei Halte hintereinander'],
    ['ein Weg zu einem Halt, den es nicht gibt', (v) => (v.route.ways![0]!.to = 'gone'), 'das sind keine zwei Halte hintereinander'],
    ['ein Weg vom Starthafen, wenn es keinen gibt', (v) => delete v.route.start, 'das sind keine zwei Halte hintereinander'],
    ['ein Starthafen am Rand der Karte', (v) => (v.route.start!.x = 396), 'Starthafen: liegt weniger als'],
    ['zwei Inseln an derselben Stelle', (v) => Object.assign(v.route.forks![0]!.other, { x: 330, y: 252 }), 'liegt näher als'],
  ])('meldet: %s', (_, change, message) => {
    expect(problems(change).join('\n')).toContain(message);
  });

  it('der Worker bekommt vom Boot nur, ab wann ein Platz gilt', () => {
    const rules = toRulesContent({ chapters: [VOYAGE], viTerms }).chapters[0]!;
    expect(rules).not.toHaveProperty('boat');
    expect(rules).not.toHaveProperty('route');
    expect(rules.rooms.map((r) => r.from)).toEqual(VOYAGE.rooms.map((r) => r.from));
    for (const r of rules.rooms) expect(Object.keys(r)).not.toContain('view');
    expect(JSON.stringify(rules)).not.toContain('viewBox');
  });
});

describe('Auftakt eines Kapitels', () => {
  const drawn = (id: string, viewBox = '0 0 400 540') => ({ viewBox, body: `<linearGradient id="${id}"/>` });
  const opened = (opening: Partial<NonNullable<Content['chapters'][number]['opening']>> = {}) => {
    const content = sample();
    content.chapters[0]!.opening = { text: words(40), art: drawn('opening-sky'), front: drawn('opening-front-bus'), ...opening };
    return content;
  };

  it('braucht es nicht in jedem Kapitel; mit passenden Zeichnungen ist er in Ordnung', () => {
    expect(checkContent(sample())).toEqual([]);
    expect(checkContent(opened())).toEqual([]);
  });

  it('braucht 30–75 Wörter', () => {
    for (const [count, ok] of [[29, false], [30, true], [75, true], [76, false]] as const) expect(openingFileSchema.safeParse({ text: words(count) }).success, `${count} Wörter`).toBe(ok);
  });

  it('seine beiden Zeichnungen haben eigene ids und liegen genau übereinander', () => {
    expect(checkContent(opened({ art: drawn('sky') }))).toEqual([expect.stringContaining('Auftakts: id "sky"')]);
    expect(checkContent(opened({ art: drawn('opening-front-sky') }))).toEqual([expect.stringContaining('das dem Vordergrund gehört')]);
    expect(checkContent(opened({ front: drawn('opening-bus') }))).toEqual([expect.stringContaining('Vordergrund des Auftakts: id "opening-bus"')]);
    expect(checkContent(opened({ front: drawn('opening-front-bus', '0 0 400 500') }))).toEqual([expect.stringContaining('dieselbe viewBox')]);
  });

  it('meldet Vietnamesisches im Text, das in keinem Begriff der Liste vorkommt', () => {
    expect(checkContent(opened({ text: `${words(40)} phở` }))).toEqual([expect.stringContaining('Auftakt: das Wort "phở"')]);
  });

  it('der Worker bekommt ihn nicht', () => {
    expect(toRulesContent(opened()).chapters[0]).not.toHaveProperty('opening');
  });
});

describe('checkComplete', () => {
  /** Das Beispiel, ergänzt um alles, was an seinen beiden Meilensteinen hängt. */
  function complete(): Content {
    const content = sample();
    const chapter = content.chapters[0]!;
    chapter.taskOrder = ['t1', 't2'];
    chapter.tasks.push({ id: 't2', type: 'reallife', title: 'T2', text: 'Do it again.', doer: 'a' });
    chapter.story.push({ id: 's2', milestone: 2, title: 'S2', text: words(60) });
    chapter.pieces.push({ id: 'lamp', name: 'Lamp', fits: ['floor'], milestone: 1, art: chapter.pieces[0]!.art });
    return content;
  }

  it('findet im vollständigen Beispiel nichts', () => {
    expect(checkContent(complete())).toEqual([]);
    expect(checkComplete(complete())).toEqual([]);
  });

  it('meldet einen Meilenstein, der hinter der letzten Aufgabe liegt', () => {
    const content = complete();
    const chapter = content.chapters[0]!;
    chapter.taskOrder = ['t1'];
    chapter.tasks = [chapter.tasks[0]!];
    expect(checkComplete(content)).toEqual([expect.stringContaining('Meilenstein 2 liegt hinter der letzten Aufgabe')]);
  });

  it('meldet einen Meilenstein ohne Szene oder mit zweien', () => {
    const content = complete();
    const chapter = content.chapters[0]!;
    chapter.story[1]!.milestone = 1;
    expect(checkComplete(content)).toEqual([expect.stringContaining('Meilenstein 1 braucht genau eine Story-Szene, hat 2'), expect.stringContaining('Meilenstein 2 braucht genau eine Story-Szene, hat 0')]);
  });

  it('meldet ein Geschenk, das leer wäre, und ein Dekostück, das nie an die Reihe käme', () => {
    const empty = complete();
    empty.chapters[0]!.pieces.pop();
    expect(checkComplete(empty)).toEqual([expect.stringContaining('Meilenstein 1 hat weder einen festen Gutschein noch ein Dekostück')]);

    const twice = complete();
    twice.chapters[0]!.pieces[0]!.milestone = 1;
    expect(checkComplete(twice)).toEqual([expect.stringContaining('Meilenstein 1 hat 2 Dekostücke')]);

    // Am Meilenstein 2 wartet schon der feste Gutschein.
    const unused = complete();
    unused.chapters[0]!.pieces[0]!.milestone = 2;
    expect(checkComplete(unused)).toEqual([expect.stringContaining('Meilenstein 2 hat einen festen Gutschein und ein Dekostück')]);
  });
});
