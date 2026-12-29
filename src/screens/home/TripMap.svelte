<script lang="ts">
  // Die Karte der Reise: die gemalten Karten der Route untereinander (Europa, Meeresband mit Schiff, Ostasien), darüber
  // die Ebene der App – die Route durch die Halte, das Schiff und die Halte selbst als Tippflächen. Wohin die Reise
  // noch geht, bleibt eine Überraschung: Namen tragen nur erreichte Halte und der nächste; die übrigen sind ein Punkt.
  // Die Namen sind HTML über der Zeichnung, damit sie auf jeder Breite gleich groß und lesbar bleiben.
  // Eine Seekarte kann mehr: Der Kurs läuft über Wegpunkte um das Land herum, das Boot steht dort, wo das Paar ist, und
  // steht eine Insel zur Wahl, führen gepunktete Linien zu beiden. Die nicht gewählte bleibt als blasser Punkt.
  import { START, type Stop, type TripChapter, type TripMap, viewBoxOf } from '../../../shared/content-schema.ts';
  import { curve, type Point, splitAt } from '../../lib/chart.ts';
  import { ferrySide, legsOf, placeNoun, shipAt, stopStates, type StopState, type TripRecord } from '../../lib/trip.ts';

  interface Props {
    chapter: TripChapter;
    record: TripRecord;
    /** Ein erreichter Halt wurde angetippt (Index in der Route). */
    onstop?: (index: number) => void;
  }
  let { chapter, record, onstop }: Props = $props();

  const legs = $derived(legsOf(chapter));
  const states = $derived(stopStates(record, chapter));
  const maps = $derived(chapter.route.maps);

  const boxOf = (map: TripMap) => viewBoxOf(map.art) ?? { x: 0, y: 0, width: 400, height: 300 };

  /** Ein Stück der Route auf einer Karte; `traveled`: schon gefahren. */
  interface Stretch {
    mapId: string;
    points: Point[];
    traveled: boolean;
  }

  const forks = $derived(chapter.route.forks ?? []);
  const missed = $derived(chapter.route.settled ?? []);
  const start = $derived(chapter.route.start);
  /** Das Boot auf der Karte; der Bus hat dort keines. */
  const ship = $derived(placeNoun(chapter) === 'boat' ? shipAt(record, chapter) : null);

  type Place = { id: string; map: string; x: number; y: number };
  /** Die Linie zwischen zwei Halten derselben Karte: gerade oder, mit Wegpunkten (route.ways), ein weicher Bogen um das Land. */
  function lineOf(a: Place, b: Place): Point[] {
    const via = chapter.route.ways?.find((way) => way.from === a.id && way.to === b.id)?.via;
    return via ? curve([[a.x, a.y], ...via, [b.x, b.y]]) : [[a.x, a.y], [b.x, b.y]];
  }

  /** Der Weg zum Halt `to`. Ist das Boot gerade auf ihm unterwegs, ist nur gefahren, was hinter ihm liegt. */
  function sail(a: Place, b: Place, to: number, traveled: boolean): Stretch[] {
    const points = lineOf(a, b);
    if (!ship || ship.to !== to || ship.t === 1) return [{ mapId: a.map, points, traveled }];
    const { before, after } = splitAt(points, ship.t);
    return [{ mapId: a.map, points: before, traveled: true }, { mapId: a.map, points: after, traveled: false }];
  }

  // Wo das Boot liegt: auf seinem Weg oder, angekommen, gleich neben dem Halt.
  const shipSpot = $derived.by(() => {
    if (!ship) return null;
    const stops = chapter.route.stops;
    const to = stops[ship.to]!;
    const from: Place | undefined = ship.to > 0 ? stops[ship.to - 1] : start && { ...start, id: START };
    if (ship.t === 1 || !from) return { map: to.map, x: to.x, y: to.y - 11 };
    const [x, y] = splitAt(lineOf(from, to), ship.t).at;
    return { map: to.map, x, y: y + 6 };
  });

  // Die Strecke zwischen zwei Halten. Wechselt sie die Karte, läuft sie über das Meeresband: aus der unteren Kante der
  // einen Karte dort, wo das Schiff ablegt, über die See bis dorthin, wo es anlegt, und in die obere Kante der nächsten.
  const stretches = $derived.by(() => {
    const found: Stretch[] = [];
    const stops = chapter.route.stops;
    if (start && stops[0]) found.push(...sail({ ...start, id: START }, stops[0], 0, states[0] !== 'ahead' && states[0] !== 'next'));
    // Zu einer Insel, die noch zur Wahl steht, führt derselbe Weg hin und weiter wie über die andere.
    for (const { at, other } of forks) {
      const [before, after] = [stops[at - 1], stops[at + 1]];
      if (before) found.push({ mapId: other.map, points: lineOf(before, other), traveled: false });
      if (after) found.push({ mapId: other.map, points: lineOf(other, after), traveled: false });
    }
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i]!;
      const b = stops[i + 1]!;
      const state = states[i + 1];
      const traveled = state === 'visited' || state === 'here';
      if (a.map === b.map) {
        found.push(...sail(a, b, i + 1, traveled));
        continue;
      }
      const from = maps.findIndex((m) => m.id === a.map);
      const to = maps.findIndex((m) => m.id === b.map);
      if (from < 0 || to <= from) continue;
      const between = maps.slice(from + 1, to);
      const first = between.find((m) => m.ferry)?.ferry;
      const last = between.findLast((m) => m.ferry)?.ferry;
      found.push({ mapId: a.map, points: [[a.x, a.y], [first?.from.x ?? a.x, boxOf(maps[from]!).height]], traveled });
      for (const sea of between) {
        if (!sea.ferry) continue;
        // Das Schiff schwimmt auf der See: Der Strich läuft knapp unter seinem Kiel.
        const { from: start, to: end } = sea.ferry;
        found.push({ mapId: sea.id, points: [[start.x, 0], [start.x, start.y - 4], [end.x, end.y - 4], [end.x, boxOf(sea).height]], traveled });
      }
      found.push({ mapId: b.map, points: [[last?.to.x ?? b.x, 0], [b.x, b.y]], traveled });
    }
    return found;
  });

  const pathOf = (points: Point[]) => points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');

  /** Namensschild eines Halts; ein unbekannter ('ahead') hat keines, einer zur Wahl ein Fragezeichen. */
  function tagOf(stop: Stop, state: StopState, open: boolean): string | null {
    if (state === 'ahead') return null;
    if (state === 'next') return open ? `${stop.name}?` : `Next: ${stop.name}`;
    return stop.name;
  }

  /** Alles, was als Punkt auf der Karte steht: die Halte, dazu die zweite Insel jeder Wahl und die nicht gewählten. */
  interface Mark {
    stop: Stop;
    index: number;
    state: StopState | 'missed';
    tag: string | null;
  }
  const marks = $derived<Mark[]>([
    ...legs.map(({ stop, index }) => {
      const state = states[index] ?? 'ahead';
      return { stop, index, state, tag: tagOf(stop, state, forks.some((fork) => fork.at === index)) };
    }),
    ...forks.map(({ at, other }) => ({ stop: other, index: at, state: states[at] ?? 'ahead', tag: tagOf(other, states[at] ?? 'ahead', true) })),
    ...missed.map(({ at, missed: stop }) => ({ stop, index: at, state: 'missed' as const, tag: stop.name })),
  ]);

  type Side = 'right' | 'left' | 'above' | 'below';
  const SIDES: Side[] = ['right', 'left', 'above', 'below'];

  /** Wie stark sich zwei Rechtecke überdecken (Fläche in px²). */
  function overlap(a: DOMRect, b: DOMRect): number {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  }

  /** Eine mögliche Lage eines Schilds: Seite, Verschiebung, das Rechteck dann und was es dort an Punkten verdeckt. */
  interface Placement {
    side: Side;
    dx: number;
    dy: number;
    rect: DOMRect;
    /** Überdeckung mit Punkten und über den Kartenrand hinaus (px²). */
    cost: number;
    /** Wie weit die Lage von der aus den Inhalten abweicht: erst die Seite, dann die Verschiebung. */
    rank: number;
  }

  /**
   * Stellt die Namensschilder einer Karte so, dass jedes ganz auf ihr liegt und weder ein anderes Schild noch einen
   * Punkt verdeckt – auch nicht den eigenen. Jedes Schild hat mehrere Lagen: jede Seite seines Punkts (die aus den
   * Inhalten, `label`, zuerst), dazu ein Stück entlang dieser Seite verschoben, aber nie so weit, dass es nicht mehr bei
   * seinem Punkt steht; am Rand rückt es nach innen. Gewählt wird erst der Reihe nach, dann prüft jedes Schild noch
   * einmal gegen alle anderen, bis sich nichts mehr ändert – so hängt nichts davon ab, welches zuerst kam. Bei gleicher
   * Überdeckung gewinnt die Lage, die den Inhalten am nächsten ist. Gemessen wird neu, sobald sich die Karte oder ein
   * Schild ändert – auch, wenn die Schrift nachlädt.
   */
  function layout(sheet: HTMLElement, _key: string) {
    const run = () => {
      const bounds = sheet.getBoundingClientRect();
      const tags = [...sheet.querySelectorAll<HTMLElement>('.tag')];
      const dots = [...sheet.querySelectorAll<HTMLElement>('.dot, .ship')].map((dot) => {
        const r = dot.getBoundingClientRect();
        return new DOMRect(r.x - 3, r.y - 3, r.width + 6, r.height + 6);
      });
      const options = tags.map((tag) => {
        const own = (tag.dataset.label as Side | undefined) ?? 'right';
        tag.style.removeProperty('--nudge');
        tag.style.removeProperty('--nudge-y');
        return [own, ...SIDES.filter((other) => other !== own)].flatMap((side, order) => {
          tag.dataset.side = side;
          const r = tag.getBoundingClientRect();
          // Über oder unter dem Punkt gleitet das Schild seitlich, neben ihm in der Höhe – der Punkt bleibt in seiner Spanne.
          const across = side === 'above' || side === 'below';
          const reach = across ? r.width / 2 - 14 : r.height / 2 - 4;
          const shifts = [0];
          for (let s = 6; s <= reach; s += 6) shifts.push(-s, s);
          return shifts.map((shift): Placement => {
            const left = r.x + (across ? shift : 0);
            const over = left + r.width - (bounds.right - 4);
            const under = bounds.left + 4 - left;
            const dx = (across ? shift : 0) + (over > 0 ? -over : under > 0 ? under : 0);
            const dy = across ? 0 : shift;
            const rect = new DOMRect(r.x + dx, r.y + dy, r.width, r.height);
            // Oben oder unten über die Karte hinaus zählt wie eine Überdeckung.
            const outside = Math.max(0, bounds.top - rect.top) + Math.max(0, rect.bottom - bounds.bottom);
            const cost = dots.reduce((sum, dot) => sum + overlap(rect, dot), 0) + outside * rect.width;
            return { side, dx, dy, rect, cost, rank: order * 1000 + Math.abs(shift) };
          });
        });
      });
      /** Die beste Lage für Schild i neben den Schildern `others` (Index in options[i]). */
      const best = (i: number, others: DOMRect[]): number => {
        let found = 0;
        let low = Infinity;
        let rank = Infinity;
        options[i]!.forEach((placement, k) => {
          const cost = placement.cost + others.reduce((sum, other) => sum + overlap(placement.rect, other), 0);
          if (cost < low || (cost === low && placement.rank < rank)) {
            found = k;
            low = cost;
            rank = placement.rank;
          }
        });
        return found;
      };
      const choice: number[] = [];
      options.forEach((_, i) => choice.push(best(i, choice.map((k, j) => options[j]![k]!.rect))));
      for (let round = 0; round < 4; round++) {
        let moved = false;
        options.forEach((_, i) => {
          const k = best(i, choice.flatMap((c, j) => (j === i ? [] : [options[j]![c]!.rect])));
          if (k !== choice[i]) {
            choice[i] = k;
            moved = true;
          }
        });
        if (!moved) break;
      }
      tags.forEach((tag, i) => {
        const { side, dx, dy } = options[i]![choice[i]!]!;
        tag.dataset.side = side;
        if (dx !== 0) tag.style.setProperty('--nudge', `${dx}px`);
        else tag.style.removeProperty('--nudge');
        if (dy !== 0) tag.style.setProperty('--nudge-y', `${dy}px`);
        else tag.style.removeProperty('--nudge-y');
      });
    };
    run();
    const watcher = new ResizeObserver(run);
    watcher.observe(sheet);
    for (const tag of sheet.querySelectorAll('.tag')) watcher.observe(tag);
    void document.fonts?.ready.then(run);
    return {
      update() {
        watcher.disconnect();
        watcher.observe(sheet);
        for (const tag of sheet.querySelectorAll('.tag')) watcher.observe(tag);
        run();
      },
      destroy: () => watcher.disconnect(),
    };
  }
</script>

<div class="chart" data-testid="trip-map">
  {#each maps as map (map.id)}
    {@const box = boxOf(map)}
    {@const side = ferrySide(record, chapter, map.id)}
    <div class="map" data-map={map.id} style="aspect-ratio: {box.width} / {box.height}" use:layout={[...marks.map(({ tag }) => tag ?? ''), shipSpot ? `${shipSpot.x} ${shipSpot.y}` : ''].join('|')}>
      <svg viewBox="{box.x} {box.y} {box.width} {box.height}" aria-hidden="true">
        {@html map.art.body}
        {#each stretches.filter((s) => s.mapId === map.id) as stretch, index (index)}
          <path class="halo" d={pathOf(stretch.points)} />
          {#if stretch.traveled}
            <path class="glow" d={pathOf(stretch.points)} />
            <path class="run" d={pathOf(stretch.points)} />
          {:else}
            <path class="todo" d={pathOf(stretch.points)} />
          {/if}
        {/each}
        {#if map.ferry && map.ferryArt}
          {@const at = map.ferry[side]}
          <g data-testid="ferry" data-side={side}>
            <svg x={at.x - map.ferry.size / 2} y={at.y - map.ferry.size} width={map.ferry.size} height={map.ferry.size} viewBox={map.ferryArt.viewBox} overflow="visible">
              {@html map.ferryArt.body}
            </svg>
          </g>
        {/if}
      </svg>

      {#if start && start.map === map.id}
        <div class="stop harbour" style="left: {((start.x - box.x) / box.width) * 100}%; top: {((start.y - box.y) / box.height) * 100}%" data-testid="harbour">
          <span class="hit" aria-hidden="true"><span class="dot"></span></span>
          <span class="tag" data-label={start.label} data-side={start.label}>{start.name}</span>
        </div>
      {/if}
      {#if shipSpot && shipSpot.map === map.id}
        <svg class="ship" viewBox="0 0 40 44" style="left: {((shipSpot.x - box.x) / box.width) * 100}%; top: {((shipSpot.y - box.y) / box.height) * 100}%" data-testid="ship" aria-hidden="true">
          <path class="sail" d="M18 3Q8 16 7 28L18 29zM21 5Q30 17 35 27L21 29z" />
          <path class="patch" d="M10.500 20l5-.6.400 5-5 .6z" />
          <path class="mast" d="M19.500 1V33" />
          <path class="hull" d="M4 31Q20 34 37 30Q34 41 28 42H12Q6 41 4 31z" />
        </svg>
      {/if}

      {#each marks.filter((mark) => mark.stop.map === map.id) as { stop, index, state, tag } (stop.id)}
        <div class="stop {state}" class:light={stop.light && (state === 'ahead' || state === 'next')} style="left: {((stop.x - box.x) / box.width) * 100}%; top: {((stop.y - box.y) / box.height) * 100}%" data-testid="stop" data-stop={stop.id} data-state={state}>
          {#if state === 'visited' || state === 'here'}
            <button type="button" class="plain hit" aria-label="Open the journal: {stop.name}" onclick={() => onstop?.(index)}>
              {#if state === 'here'}<span class="aura fx-twinkle"></span>{/if}
              <span class="dot"></span>
            </button>
          {:else}
            <span class="hit" aria-hidden="true"><span class="dot"></span></span>
          {/if}
          <!-- Das Schild steht neben der Tippfläche, nicht darin: So liegt es unter den Punkten der anderen Halte. -->
          {#if tag}
            <span class="tag" data-label={stop.label} data-side={stop.label}>{tag}{#if state === 'missed'}<small>One for next time</small>{/if}</span>
          {/if}
        </div>
      {/each}
    </div>
  {/each}
</div>

<style>
  /* Ein Blatt Papier, das auf dem Abendhimmel liegt: die Karten ohne Fugen untereinander. */
  .chart {
    position: relative;
    display: flex;
    flex-direction: column;
    /* Wie das Haus bleibt die Karte im Querformat handlich. */
    max-width: 520px;
    margin-inline: auto;
    overflow: hidden;
    border-radius: 20px;
    background: var(--cream-deep);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--wood) 35%, transparent),
      0 18px 32px -16px color-mix(in srgb, var(--ink) 70%, transparent);
  }

  .map {
    position: relative;
    width: 100%;
  }

  .map > svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Die Route: unter der Linie ein heller Saum, damit sie auf Land wie auf See zu sehen ist. */
  path {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .halo {
    stroke: var(--cream);
    stroke-width: 7;
    opacity: 0.6;
  }

  .glow {
    stroke: var(--lantern);
    stroke-width: 13;
    opacity: 0.5;
  }

  .run {
    stroke: var(--terracotta);
    stroke-width: 3.500;
  }

  /* Was noch kommt: nur Punkte. */
  .todo {
    stroke: var(--ink-soft);
    stroke-width: 3;
    stroke-dasharray: 0.1 8;
  }

  /* Ein Halt: ein Punkt in der Mitte einer Tippfläche von 44 px, Schild daneben. */
  .stop {
    position: absolute;
    width: 0;
    height: 0;
  }

  /* Die Punkte liegen über allen Schildern, der aktuelle Halt über allen Punkten. */
  .hit {
    z-index: 2;
  }

  .here .hit {
    z-index: 3;
  }

  /* Rund: Zwei Halte liegen mindestens TRIP.minStopGap auseinander (shared/content-schema.ts), so überdecken sich
     ihre Tippflächen auch bei 375 px Breite nicht – als Quadrate täten sie es über Eck. */
  .hit {
    position: absolute;
    left: calc(var(--tap) / -2);
    top: calc(var(--tap) / -2);
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border-radius: 50%;
  }

  /* Ein noch nicht erreichter Halt ist nur ein Punkt: Er nimmt keine Taps an, die einem Nachbarn gelten. */
  span.hit {
    pointer-events: none;
  }

  .dot {
    display: block;
    border-radius: 50%;
  }

  .visited .dot {
    width: 15px;
    height: 15px;
    background: var(--lantern);
    box-shadow:
      0 0 0 2px var(--ink),
      0 0 12px 5px color-mix(in srgb, var(--lantern) 60%, transparent);
  }

  .here .dot {
    position: relative;
    width: 21px;
    height: 21px;
    background: var(--lantern);
    box-shadow:
      0 0 0 3px var(--ink),
      0 0 0 6px var(--lantern),
      0 0 18px 8px color-mix(in srgb, var(--lantern) 70%, transparent);
  }

  .aura {
    position: absolute;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--lantern) 85%, transparent), transparent 70%);
    pointer-events: none;
  }

  .next .dot {
    width: 17px;
    height: 17px;
    background: var(--cream);
    box-shadow: 0 0 0 3px var(--petrol);
  }

  .ahead .dot {
    width: 9px;
    height: 9px;
    background: color-mix(in srgb, var(--cream) 80%, transparent);
    box-shadow: 0 0 0 1.500px color-mix(in srgb, var(--ink-soft) 70%, transparent);
  }

  /* Das Ziel: ein kleines Licht, das von Anfang an brennt. */
  .light .dot {
    width: 11px;
    height: 11px;
    background: var(--lantern);
    box-shadow:
      0 0 0 1.500px var(--ink),
      0 0 14px 7px color-mix(in srgb, var(--lantern) 70%, transparent);
  }

  /* Die Insel, die es diesmal nicht wurde. */
  .missed .dot {
    width: 11px;
    height: 11px;
    background: color-mix(in srgb, var(--cream) 45%, transparent);
    box-shadow: 0 0 0 1.500px color-mix(in srgb, var(--ink) 55%, transparent);
  }

  .missed .tag {
    background: color-mix(in srgb, var(--cream) 78%, transparent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--wood) 30%, transparent);
    font-size: 0.95rem;
  }

  .missed small {
    display: block;
    color: var(--ink-soft);
    font-family: var(--font-body);
    font-size: 0.8rem;
    font-weight: 700;
  }

  .harbour .dot {
    width: 11px;
    height: 11px;
    background: var(--cream);
    box-shadow: 0 0 0 3px var(--ink);
  }

  /* Das Boot des Paars. Es liegt über Linien und Schildern, nimmt aber keinen Tipp an. */
  .map > .ship {
    position: absolute;
    z-index: 4;
    width: 34px;
    height: 37px;
    translate: -50% -100%;
    pointer-events: none;
  }

  .ship .sail {
    fill: var(--cream);
    stroke: var(--ink);
    stroke-width: 1.200;
    stroke-linejoin: round;
  }

  .ship .patch {
    fill: var(--petrol);
  }

  .ship .mast {
    stroke: var(--wood);
    stroke-width: 2;
  }

  .ship .hull {
    fill: var(--terracotta);
    stroke: var(--ink);
    stroke-width: 1.200;
    stroke-linejoin: round;
  }

  /* Das Namensschild: hell, mit Schatten, daneben oder darüber. Seine Seite setzt `layout`, falls es nicht passt. */
  .tag {
    position: absolute;
    z-index: 1;
    padding: 1px 9px 2px;
    border-radius: 9px;
    background: var(--cream);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--wood) 30%, transparent),
      var(--lift);
    color: var(--ink);
    font-family: var(--font-title);
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.3;
    white-space: nowrap;
    translate: var(--nudge, 0) var(--nudge-y, 0);
    pointer-events: none;
  }

  .here .tag {
    background: var(--lantern);
  }

  .next .tag {
    box-shadow: 0 0 0 2px var(--petrol);
  }

  /* Der Bezugspunkt ist der Punkt des Halts selbst (die Mitte der Tippfläche). */
  .tag[data-side='right'] {
    left: 17px;
    top: 0;
    transform: translateY(-50%);
  }

  .tag[data-side='left'] {
    right: 17px;
    top: 0;
    transform: translateY(-50%);
  }

  .tag[data-side='above'] {
    bottom: 15px;
    left: 0;
    transform: translateX(-50%);
  }

  .tag[data-side='below'] {
    top: 15px;
    left: 0;
    transform: translateX(-50%);
  }
</style>
