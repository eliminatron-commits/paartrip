// Kapitel 2 ("On the Road", die Reise im Campingbus), wie es unter content/chapter-2 liegt – gemessen am gebauten
// Bündel: die Eckdaten und Geschenke, die Mischung der Aufgaben, der Katalog des Busses, die vietnamesischen Begriffe
// und dass der größte mögliche Stand den Plan in state-size.ts nicht überschreitet (P11-02, -03, -05, -07, -09).
// Was jedes Kapitel einhalten muss, prüft checkComplete (content-schema.ts); hier stehen die Zahlen dieses einen.
import { describe, expect, it } from 'vitest';
import generated from '../generated/content.json';
import { type Chapter, checkComplete, checkContent, contentSchema, isTrip, type Task, type TripChapter } from './content-schema.ts';
import { PLANS } from './state-size.ts';

const content = contentSchema.parse(generated);
const chapter = content.chapters.find((c): c is TripChapter => c.number === 2 && isTrip(c))!;
const one = content.chapters.find((c) => c.number === 1)!;
const count = <T>(items: T[], is: (item: T) => boolean) => items.filter(is).length;

/**
 * Vorgabe des Nutzers (2026-12-10/11, tests.json P11-02): je Halt der Reihe nach das Geschenk an seinem Meilenstein.
 * `named`: Woran man merkt, dass ein Text dieses Geschenk nennt (Szenen dürfen das nicht).
 */
const GIFTS: { stop: string; deco?: string; coupon?: RegExp; named: RegExp }[] = [
  { stop: 'hamburg', deco: 'deco-lighthouse-lamp', named: /lighthouse/i },
  { stop: 'alps', coupon: /foot massage/i, named: /massage/i },
  { stop: 'tuscany', deco: 'deco-olive-tree', named: /olive tree/i },
  { stop: 'provence', coupon: /breakfast in bed/i, named: /breakfast in bed/i },
  { stop: 'barcelona', deco: 'deco-fan', named: /\bfan\b/i },
  { stop: 'lisbon', deco: 'deco-azulejo', named: /azulejo|painted tile/i },
  { stop: 'kyoto', deco: 'deco-bonsai', named: /bonsai/i },
  { stop: 'seoul', coupon: /movie/i, named: /\b(movie|film)\b/i },
  { stop: 'chiang-mai', deco: 'deco-paper-umbrella', named: /umbrella|parasol/i },
  { stop: 'angkor', coupon: /chore/i, named: /\bchores?\b/i },
  { stop: 'ha-long', deco: 'deco-junk-boat', named: /junk boat/i },
  { stop: 'da-nang', coupon: /weekend away/i, named: /\bweekend\b/i },
];
const STOPS = 12;
const TASKS = 60;
const PER_STOP = TASKS / STOPS;

/** Antwortart einer Frage so, wie die Oberfläche sie nennt: "Dies oder das" ist eine Auswahl mit genau zwei Antworten. */
const formatOf = (task: Task): string => {
  if (task.type !== 'knowme') return task.type;
  return task.answer.kind === 'choice' && task.answer.options.length === 2 ? 'either' : task.answer.kind;
};
const isQuestion = (task: Task) => task.type === 'knowme';
/** Die Aufgaben von Halt `i` (ab 0): die fünf bis zu seinem Meilenstein. */
const legOf = (i: number) => chapter.tasks.slice(i * PER_STOP, (i + 1) * PER_STOP);

describe('Kapitel 2: Eckdaten', () => {
  it('besteht Bezugs- und Vollständigkeitsprüfung', () => {
    expect(checkContent(content)).toEqual([]);
    expect(checkComplete(content)).toEqual([]);
  });

  it('ist die Reise: Kapitel 2, 60 Aufgaben, ein Bauzug jede dritte, im ersten Zug wählt b', () => {
    expect(chapter).toBeDefined();
    expect(chapter.kind).toBe('trip');
    expect(chapter.tasks).toHaveLength(TASKS);
    expect(chapter.build.every).toBe(3);
    expect(chapter.build.firstChooser).toBe('b');
    expect(Math.floor(chapter.tasks.length / chapter.build.every!)).toBe(20);
  });

  it('12 Halte in der Reihenfolge der Route, Meilensteine nach 5, 10, …, 60 – je Halt einer', () => {
    expect(chapter.route.stops.map((s) => s.id)).toEqual(GIFTS.map((g) => g.stop));
    expect(chapter.milestones).toEqual(Array.from({ length: STOPS }, (_, i) => (i + 1) * PER_STOP));
    // Halt i endet mit Meilenstein i + 1 (ab 1): die Karte ist die Reihenfolge der Halte.
    expect(chapter.route.stops).toHaveLength(chapter.milestones.length);
    expect(chapter.route.maps.length).toBeGreaterThanOrEqual(2);
  });

  it('je Meilenstein genau eine Szene und genau ein Geschenk: ein Dekostück oder ein fester Gutschein', () => {
    expect(chapter.story.map((s) => s.milestone).sort((x, y) => x - y)).toEqual(chapter.milestones);
    const decos = chapter.pieces.filter((p) => p.milestone !== undefined);
    for (const milestone of chapter.milestones) {
      const gifts = count(decos, (p) => p.milestone === milestone) + count(chapter.coupons, (c) => c.milestone === milestone);
      expect(gifts, `Meilenstein ${milestone}`).toBe(1);
    }
  });

  it('Dekostücke an 5, 15, 25, 30, 35, 45, 55; feste Gutscheine von a an b an 10, 20, 40, 50, 60 – am Ende des richtigen Halts', () => {
    const decos = chapter.pieces.filter((p) => p.milestone !== undefined);
    expect(decos.map((p) => p.milestone).sort((x, y) => x! - y!)).toEqual([5, 15, 25, 30, 35, 45, 55]);
    expect([...chapter.coupons].sort((x, y) => x.milestone - y.milestone).map((c) => [c.milestone, c.from, c.to])).toEqual([10, 20, 40, 50, 60].map((m) => [m, 'a', 'b']));
    GIFTS.forEach((gift, i) => {
      const milestone = (i + 1) * PER_STOP;
      const where = `Halt ${gift.stop} (Meilenstein ${milestone})`;
      if (gift.deco) {
        expect(decos.find((p) => p.milestone === milestone)?.id, where).toBe(gift.deco);
      } else {
        expect(chapter.coupons.find((c) => c.milestone === milestone)?.text, where).toMatch(gift.coupon!);
      }
    });
  });

  it('keine Szene nennt ein bestimmtes Geschenk – ein Dekostück liegt nur da, wo kein geheimer Gutschein hinterlegt wurde', () => {
    // Die Muster taugen: Jedes trifft den Namen seines Dekostücks bzw. den Text seines Gutscheins.
    GIFTS.forEach((gift, i) => {
      const milestone = (i + 1) * PER_STOP;
      const text = chapter.pieces.find((p) => p.milestone === milestone)?.name ?? chapter.coupons.find((c) => c.milestone === milestone)?.text;
      expect(text, gift.stop).toMatch(gift.named);
    });
    for (const scene of chapter.story) for (const gift of GIFTS) expect(`${scene.title} ${scene.text}`, `Szene ${scene.id}`).not.toMatch(gift.named);
  });

  it('Platz für alles: 27 Plätze = 20 Bauzüge + 7 Dekostücke, auch je Platzart, auf die Dekostücke passen', () => {
    const builds = Math.floor(chapter.tasks.length / chapter.build.every!);
    const decos = chapter.pieces.filter((p) => p.milestone !== undefined);
    const spots = chapter.rooms.flatMap((r) => r.spots);
    expect(builds).toBe(20);
    expect(decos).toHaveLength(7);
    expect(spots).toHaveLength(builds + decos.length);
    expect(spots).toHaveLength(27);
    // Jede Gruppe von Dekostücken, die nur auf bestimmte Arten passt, findet dort Platz (Hall'sche Bedingung für die
    // vorkommenden Mengen von Arten), und jede Art, auf die eins passt, hat Plätze.
    for (const deco of decos) {
      const allowed = new Set(deco.fits);
      const crowd = count(decos, (p) => p.fits.every((kind) => allowed.has(kind)));
      expect(count(spots, (s) => allowed.has(s.kind)), `Plätze für ${deco.id} (${deco.fits.join('/')})`).toBeGreaterThanOrEqual(crowd);
    }
    // Dass auch mit den Bauzügen zusammen immer Platz bleibt, spielt chapter-2-build.test.ts in vielen Häusern durch.
  });

  it('der leere Bus: kein Platz auf einem Sitz, einem Bett oder frei im Gang, und keiner braucht ein Möbel', () => {
    // Der Innenraum ist der Raum mit der Sitzecke (Dach und Platz unter der Markise sind eigene Räume mit eigenen Koordinaten).
    const inside = chapter.rooms.find((r) => r.spots.some((s) => s.kind === 'seating'))!.spots;
    expect(inside).toHaveLength(17);
    const spots = chapter.rooms.flatMap((r) => r.spots);
    const FURNITURE = ['seating', 'kitchen', 'bed', 'bunk'];
    for (const kind of FURNITURE) expect(count(spots, (s) => s.kind === kind), `Plätze für ${kind}`).toBe(1);
    expect(spots.filter((s) => s.kind === 'floor')).toEqual([]);
    const furniture = inside.filter((s) => FURNITURE.includes(s.kind));
    const floor = Math.max(...furniture.map((s) => s.y));
    for (const spot of inside.filter((s) => !FURNITURE.includes(s.kind))) {
      // Über Kopf- oder Bordhöhe, nie unten im Gang: deutlich über der Linie, auf der die Möbel stehen.
      expect(floor - spot.y, `${spot.id} liegt unten im Gang`).toBeGreaterThan(40);
      // Gardinen und Lampen gehören über die Möbel. Was steht oder an der Wand hängt, liegt daneben: Sein Fußpunkt fällt in kein
      // Möbelfeld – sonst läge es auf Sitz oder Bett oder hinge in der Luft, solange das Möbel fehlt.
      if (spot.kind === 'curtain' || spot.kind === 'ceiling') continue;
      const on = furniture.filter((f) => Math.abs(spot.x - f.x) < f.size / 2 && spot.y > f.y - f.size && spot.y <= f.y);
      expect(on.map((f) => f.id), `${spot.id} liegt auf einem Möbel`).toEqual([]);
    }
  });
});

describe('Kapitel 2: Auftakt', () => {
  it('hat einen Auftakt: zwei gefüllte Zeichnungen nur mit den bekannten fx-Klassen, kein Geschenk im Text – Kapitel 1 hat keinen', () => {
    const { opening } = chapter;
    expect(opening).toBeDefined();
    const known = new Set(['fx-flicker', 'fx-twinkle', 'fx-steam', 'fx-smoke', 'fx-drift', 'fx-sway']);
    for (const art of [opening!.art, opening!.front]) {
      expect(art.body.length).toBeGreaterThan(1000);
      for (const [, classes = ''] of art.body.matchAll(/\bclass="([^"]*)"/g)) for (const name of classes.split(/\s+/).filter(Boolean)) expect(known.has(name), name).toBe(true);
    }
    for (const gift of GIFTS) expect(opening!.text).not.toMatch(gift.named);
    expect(one.opening).toBeUndefined();
  });
});

describe('Kapitel 2: Mischung der Aufgaben', () => {
  it('36 Fragen, 12 Aufgaben im echten Leben, 12 mit Notiz oder Foto und keine Rätsel', () => {
    expect(count(chapter.tasks, (t) => t.type === 'knowme')).toBe(36);
    expect(count(chapter.tasks, (t) => t.type === 'reallife')).toBe(12);
    expect(count(chapter.tasks, (t) => t.type === 'share')).toBe(12);
    expect(count(chapter.tasks, (t) => t.type === 'puzzle')).toBe(0);
  });

  it('die Fragen kommen in allen sieben Antwortarten, jede mindestens viermal', () => {
    const formats = chapter.tasks.filter(isQuestion).map(formatOf);
    expect(new Set(formats)).toEqual(new Set(['choice', 'either', 'text', 'sentence', 'who', 'scale', 'rank']));
    for (const format of new Set(formats)) expect(count(formats, (f) => f === format), format).toBeGreaterThanOrEqual(4);
  });

  it('Aufgaben im echten Leben richten sich abwechselnd an einen oder an beide, und an a und b gleich oft allein', () => {
    const tasks = chapter.tasks.filter((t) => t.type === 'reallife');
    const single = tasks.map((t) => t.doer !== 'both');
    expect(single.filter((s, i) => i > 0 && s === single[i - 1])).toEqual([]);
    expect(count(tasks, (t) => t.doer === 'a')).toBe(count(tasks, (t) => t.doer === 'b'));
    expect(count(tasks, (t) => t.doer === 'a')).toBeGreaterThan(0);
  });

  it('Notiz und Foto: beide Arten, und a und b tragen gleich oft allein bei', () => {
    const tasks = chapter.tasks.filter((t) => t.type === 'share');
    expect(count(tasks, (t) => t.kind === 'photo')).toBeGreaterThan(0);
    expect(count(tasks, (t) => t.kind === 'note')).toBeGreaterThan(0);
    expect(count(tasks, (t) => t.doer === 'a')).toBe(count(tasks, (t) => t.doer === 'b'));
    expect(count(tasks, (t) => t.doer === 'a')).toBeGreaterThan(0);
    expect(count(tasks, (t) => t.doer === 'both')).toBeGreaterThan(0);
  });

  it('Echtes Leben und Notiz oder Foto stehen nie zweimal hintereinander – dazwischen liegt immer eine Frage', () => {
    const repeats = chapter.tasks.filter((t, i) => i > 0 && !isQuestion(t) && !isQuestion(chapter.tasks[i - 1]!)).map((t) => t.id);
    expect(repeats).toEqual([]);
  });

  it('Fragen kommen höchstens zweimal hintereinander, und dann in verschiedenen Antwortarten', () => {
    let run: Task[] = [];
    const runs: Task[][] = [];
    for (const task of chapter.tasks) {
      if (isQuestion(task)) run.push(task);
      else {
        runs.push(run);
        run = [];
      }
    }
    runs.push(run);
    for (const r of runs) {
      expect(r.length, r.map((t) => t.id).join(', ')).toBeLessThanOrEqual(2);
      if (r.length === 2) expect(formatOf(r[0]!), r.map((t) => t.id).join(', ')).not.toBe(formatOf(r[1]!));
    }
  });

  it('jeder Halt hat mindestens eine Notiz- oder Foto-Aufgabe und eine Frage – seine Tagebuchseite zeigt mehr als die Postkarte', () => {
    for (let i = 0; i < STOPS; i++) {
      const leg = legOf(i);
      const stop = chapter.route.stops[i]!.id;
      expect(leg, stop).toHaveLength(PER_STOP);
      expect(count(leg, (t) => t.type === 'share'), `${stop}: Notiz oder Foto`).toBeGreaterThanOrEqual(1);
      expect(count(leg, isQuestion), `${stop}: Frage`).toBeGreaterThanOrEqual(1);
    }
  });

  it('keine Aufgabe von Kapitel 1 kehrt wieder: keine gleiche id, kein gleicher Titel oder gleiche Frage', () => {
    const ids = new Set(one.tasks.map((t) => t.id));
    for (const task of chapter.tasks) expect(ids.has(task.id), task.id).toBe(false);
    const key = (task: Task) => (task.type === 'knowme' ? task.question : task.type === 'puzzle' ? task.title : task.type === 'share' ? task.title : task.title).toLowerCase();
    const old = new Set(one.tasks.map(key));
    for (const task of chapter.tasks) expect(old.has(key(task)), task.id).toBe(false);
  });
});

/** Dieselbe Zeichnung ohne ihre Datei-id in den ids – so fällt auf, wenn ein Stück nur umbenannt wurde. */
const shape = (piece: Chapter['pieces'][number]) => `${piece.art.viewBox}|${piece.art.body.replaceAll(`${piece.id}-`, '')}`;

describe('Kapitel 2: Katalog des Busses', () => {
  const offered = chapter.pieces.filter((p) => p.milestone === undefined);
  const spots = chapter.rooms.flatMap((r) => r.spots);

  it('jedes Stück passt auf eine Platzart, die der Bus hat', () => {
    const kinds = new Set(spots.map((s) => s.kind));
    for (const piece of chapter.pieces) expect(piece.fits.some((kind) => kinds.has(kind)), piece.id).toBe(true);
    // Und jede Platzart des Busses ist besetzbar.
    for (const kind of kinds) expect(count(chapter.pieces, (p) => p.fits.includes(kind)), kind).toBeGreaterThan(0);
  });

  it('für jede Platzart gibt es mehr Angebotsstücke, die nur auf diese Art passen, als Plätze – auch im ungünstigsten Fall bleibt etwas zu wählen', () => {
    for (const kind of new Set(spots.map((s) => s.kind))) {
      const places = count(spots, (s) => s.kind === kind);
      const only = count(offered, (p) => p.fits.length === 1 && p.fits[0] === kind);
      expect(only, `Stücke nur für "${kind}" (${places} Plätze)`).toBeGreaterThan(places);
    }
  });

  it('kein Stück aus Kapitel 1 kehrt wieder: keine gleiche id, kein gleicher Name, keine gleiche Zeichnung', () => {
    const ids = new Set(one.pieces.map((p) => p.id));
    const names = new Set(one.pieces.flatMap((p) => [p.name, ...(p.nameVi ? [p.nameVi] : [])].map((n) => n.toLowerCase())));
    const shapes = new Set(one.pieces.map(shape));
    for (const piece of chapter.pieces) {
      expect(ids.has(piece.id), `${piece.id}: id`).toBe(false);
      expect(names.has(piece.name.toLowerCase()), `${piece.id}: Name`).toBe(false);
      if (piece.nameVi) expect(names.has(piece.nameVi.toLowerCase()), `${piece.id}: Zweitname`).toBe(false);
      expect(shapes.has(shape(piece)), `${piece.id}: Zeichnung`).toBe(false);
    }
    // Auch untereinander ist jedes Stück ein eigenes.
    expect(new Set(chapter.pieces.map((p) => p.name.toLowerCase())).size).toBe(chapter.pieces.length);
    expect(new Set(chapter.pieces.map(shape)).size).toBe(chapter.pieces.length);
  });

  it('rund ein Viertel der Stücke trägt einen vietnamesischen Zweitnamen', () => {
    const share = count(chapter.pieces, (p) => p.nameVi !== undefined) / chapter.pieces.length;
    expect(share).toBeGreaterThanOrEqual(0.2);
    expect(share).toBeLessThanOrEqual(0.33);
  });

  it('jede Zeichnung füllt ein 100×100-Feld (viewBox 0 0 100 100) und bewegt sich nur über die bekannten fx-Klassen', () => {
    const known = new Set(['fx-flicker', 'fx-twinkle', 'fx-steam', 'fx-smoke', 'fx-drift', 'fx-sway']);
    for (const piece of chapter.pieces) {
      expect(piece.art.viewBox, piece.id).toBe('0 0 100 100');
      expect(piece.art.body.length, `${piece.id}: nicht leer`).toBeGreaterThan(100);
      for (const [, classes = ''] of piece.art.body.matchAll(/\bclass="([^"]*)"/g)) {
        for (const name of classes.split(/\s+/).filter(Boolean)) expect(known.has(name), `${piece.id}: Klasse ${name}`).toBe(true);
      }
    }
  });
});

describe('Kapitel 2: Vietnamesische Begriffe', () => {
  const words = (s: string): string[] => s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  const foreign = (word: string) => /[^a-z]/.test(word);
  const terms = content.viTerms;

  /** Alle Texte der Dateien von Kapitel 2, unter dem Pfad, den eine Fundstelle nennt. */
  function texts(): Map<string, string> {
    const dir = 'content/chapter-2';
    const map = new Map<string, string>();
    for (const piece of chapter.pieces) map.set(`${dir}/pieces/${piece.id}.json`, `${piece.name} ${piece.nameVi ?? ''}`);
    for (const task of chapter.tasks) map.set(`${dir}/tasks/${task.id}.json`, JSON.stringify(task));
    for (const scene of chapter.story) map.set(`${dir}/story/${scene.id}.json`, `${scene.title} ${scene.text}`);
    for (const stop of chapter.route.stops) map.set(`${dir}/stops/${stop.id}.json`, `${stop.name} ${stop.nameInText ?? ''} ${stop.nameVi ?? ''} ${stop.region} ${stop.postcard.text}`);
    for (const m of chapter.route.maps) map.set(`${dir}/maps/${m.id}.json`, m.name);
    for (const room of chapter.rooms) map.set(`${dir}/rooms/${room.id}.json`, room.name);
    map.set(`${dir}/coupons.json`, chapter.coupons.map((c) => c.text).join(' '));
    map.set(`${dir}/chapter.json`, `${chapter.title} ${chapter.titleVi}`);
    return map;
  }

  it('Titel, Zweitnamen und Zweitnamen der Halte stehen in der Liste, mit Bedeutung und Fundstelle', () => {
    const used = [chapter.titleVi, ...chapter.pieces.flatMap((p) => (p.nameVi ? [p.nameVi] : [])), ...chapter.route.stops.flatMap((s) => (s.nameVi ? [s.nameVi] : []))];
    expect(used.filter((term) => !terms.some((t) => t.term === term))).toEqual([]);
    for (const term of terms) {
      expect(term.meaning.length, term.term).toBeGreaterThan(0);
      expect(term.where.length, term.term).toBeGreaterThan(0);
    }
  });

  it('jede Fundstelle in Kapitel 2 nennt eine Datei unter content/, in der der Begriff wirklich vorkommt – auch Name, Region und Postkarte der Halte', () => {
    const all = texts();
    let checked = 0;
    for (const term of terms) {
      for (const where of term.where) {
        const file = where.split(':')[0]!;
        // Kapitel 1 prüft shared/chapter-1.test.ts; ein Pfad unter content/, den keiner der beiden kennt, ist ein Vertipper.
        if (file.startsWith('content/')) expect(file, term.term).toMatch(/^content\/chapter-[12]\//);
        if (!file.startsWith('content/chapter-2/')) continue;
        const text = all.get(file);
        expect(text, `${term.term}: ${file} gibt es nicht`).toBeDefined();
        // Mindestens ein Wort des Begriffs steht dort (in einer Aufgabe steht nur "rau thơm", nicht jeder Teil des Begriffs).
        expect(words(term.term).some((word) => words(text!).includes(word)), `${term.term} in ${file}`).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('jedes Wort mit Sonderbuchstaben in Kapitel 2 steht in einem Begriff, der diese Datei als Fundstelle nennt – kein französisches oder portugiesisches Wort', () => {
    for (const [file, text] of texts()) {
      for (const word of new Set(words(text).filter(foreign))) {
        const listed = terms.some((t) => words(t.term).includes(word) && t.where.some((w) => w.split(':')[0] === file));
        expect(listed, `"${word}" in ${file} hat keine Fundstelle`).toBe(true);
      }
    }
  });
});

describe('Kapitel 2: Größe', () => {
  const plan = PLANS.find((p) => p.number === 2)!;

  it('die echten Zahlen überschreiten den Plan, an dem der größtmögliche Stand gemessen wird, nicht', () => {
    const spots = chapter.rooms.flatMap((r) => r.spots).length;
    expect(plan).toBeDefined();
    expect(count(chapter.tasks, (t) => t.type === 'knowme')).toBeLessThanOrEqual(plan.questions);
    expect(count(chapter.tasks, (t) => t.type === 'share')).toBeLessThanOrEqual(plan.notes);
    expect(count(chapter.tasks, (t) => t.type === 'puzzle')).toBeLessThanOrEqual(plan.puzzles);
    expect(count(chapter.tasks, (t) => t.type === 'reallife')).toBeLessThanOrEqual(plan.reallife);
    expect(chapter.milestones.length).toBeLessThanOrEqual(plan.milestones);
    expect(spots).toBeLessThanOrEqual(plan.spots);
    // Aufgaben insgesamt: Der Plan zählt jede Art einzeln, die Summe darf nicht darüber liegen.
    expect(chapter.tasks.length).toBeLessThanOrEqual(plan.questions + plan.notes + plan.puzzles + plan.reallife);
  });

  it('der Plan für Kapitel 2 ist auf die Wahl des Nutzers gebracht: 36 Fragen, 12 Notizen oder Fotos, keine Rätsel', () => {
    expect([plan.questions, plan.notes, plan.puzzles]).toEqual([36, 12, 0]);
  });
});
