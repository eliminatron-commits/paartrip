<script lang="ts">
  // Die Karte der Reise: die gemalten Karten der Route untereinander (Europa, Meeresband mit Schiff, Ostasien), darüber
  // die Ebene der App – die Route durch die Halte, das Schiff und die Halte selbst als Tippflächen. Wohin die Reise
  // noch geht, bleibt eine Überraschung: Namen tragen nur erreichte Halte und der nächste; die übrigen sind ein Punkt.
  // Die Namen sind HTML über der Zeichnung, damit sie auf jeder Breite gleich groß und lesbar bleiben.
  import { type Stop, type TripChapter, type TripMap, viewBoxOf } from '../../../shared/content-schema.ts';
  import { ferrySide, legsOf, stopStates, type StopState, type TripRecord } from '../../lib/trip.ts';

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

  type Point = [number, number];
  /** Ein Stück der Route auf einer Karte; `traveled`: schon gefahren. */
  interface Stretch {
    mapId: string;
    points: Point[];
    traveled: boolean;
  }

  // Die Strecke zwischen zwei Halten. Wechselt sie die Karte, läuft sie über das Meeresband: aus der unteren Kante der
  // einen Karte dort, wo das Schiff ablegt, über die See bis dorthin, wo es anlegt, und in die obere Kante der nächsten.
  const stretches = $derived.by(() => {
    const found: Stretch[] = [];
    const stops = chapter.route.stops;
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i]!;
      const b = stops[i + 1]!;
      const state = states[i + 1];
      const traveled = state === 'visited' || state === 'here';
      if (a.map === b.map) {
        found.push({ mapId: a.map, points: [[a.x, a.y], [b.x, b.y]], traveled });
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

  /** Namensschild eines Halts; ein unbekannter ('ahead') hat keines. */
  function tagOf(stop: Stop, state: StopState): string | null {
    if (state === 'ahead') return null;
    return state === 'next' ? `Next: ${stop.name}` : stop.name;
  }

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
      const dots = [...sheet.querySelectorAll<HTMLElement>('.dot')].map((dot) => {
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
    <div class="map" data-map={map.id} style="aspect-ratio: {box.width} / {box.height}" use:layout={legs.map((leg) => tagOf(leg.stop, states[leg.index] ?? 'ahead') ?? '').join('|')}>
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

      {#each legs.filter((leg) => leg.stop.map === map.id) as { stop, index } (stop.id)}
        {@const state = states[index] ?? 'ahead'}
        {@const tag = tagOf(stop, state)}
        <div class="stop {state}" style="left: {((stop.x - box.x) / box.width) * 100}%; top: {((stop.y - box.y) / box.height) * 100}%" data-testid="stop" data-stop={stop.id} data-state={state}>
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
            <span class="tag" data-label={stop.label} data-side={stop.label}>{tag}</span>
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
