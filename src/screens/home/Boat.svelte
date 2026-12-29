<script lang="ts">
  // Das Boot einer Seereise, wie der Bus zum Wischen, aber in zwei Ansichten, jede einen Bildschirm hoch: an Deck (Segel, Himmel,
  // Insel) und unter Deck (Schnitt durch die Kajüte). Gewechselt wird mit dem Schalter oder einem Tipp auf die Luke; sucht ein
  // Stück seinen Platz, öffnet sich von selbst die Ansicht, in der er liegt. Während eines Umbaus liegt das Boot im Hafen am Steg,
  // die Werft daneben. Was wo liegt, rechnet src/lib/boat.ts aus.
  import { untrack } from 'svelte';
  import { BOAT_MARGIN, BOAT_VIEWS, type BoatView, MIN_BOAT_WIDTH } from '../../../shared/boat.ts';
  import { type SvgArt, viewBoxOf } from '../../../shared/content-schema.ts';
  import { type BoatChapter, boatScene } from '../../lib/boat.ts';
  import { type Built, furnishing } from '../../lib/furnish.svelte.ts';
  import { climb, dissolve } from '../../lib/motion.ts';
  import type { TripRecord } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import Pan from './Pan.svelte';
  import PieceBar from './PieceBar.svelte';
  import RoomView from './RoomView.svelte';

  interface Props {
    /** Der Stand der Reise: die Sicht oder ein abgeschlossenes Kapitel (`ended`). */
    record: Built & TripRecord;
    chapter: BoatChapter;
    readonly?: boolean;
  }
  let { record, chapter, readonly = false }: Props = $props();

  const furnish = furnishing(() => ({ built: record, chapter, readonly }));
  const { placed, targets, selected } = $derived(furnish);
  const scene = $derived(boatScene(record, chapter));
  const view = $derived(ui.deck);
  const other = $derived<BoatView>(view === 'deck' ? 'below' : 'deck');
  const NAMES = { deck: 'On deck', below: 'Below deck' } as const;

  /** Die Landschaft hinter dem Boot: der Halt, unterwegs die See, unter Deck das Wasser. */
  const backdrop = $derived(scene.sea ? chapter.route.crossing! : scene.leg!.stop);
  const place = $derived(scene.sea ? 'crossing' : scene.leg!.stop.id);
  const cols = (units: number) => units / MIN_BOAT_WIDTH;
  const widthOf = (art: SvgArt) => viewBoxOf(art)?.width ?? scene.world + 2 * BOAT_MARGIN;
  const parts = $derived(new Map(chapter.boat.parts.map((part) => [part.id, part.art])));

  const has = (side: BoatView) => scene.sides[side].room.spots.some((spot) => targets.has(spot.id));
  // Wer ein Stück aufstellt, soll nicht suchen müssen, wo es hingehört.
  $effect.pre(() => {
    if (targets.size > 0 && !has(view) && has(other)) ui.deck = other;
  });

  let root = $state<HTMLElement | null>(null);
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  $effect(() => {
    void view;
    if (readonly || !ui.placing || !root) return;
    root.querySelector('.target')?.scrollIntoView({ block: 'center', inline: 'center', behavior: calm() ? 'auto' : 'smooth' });
  });

  // Während gebaut wird, beginnt das Bild bei der Tafel am Steg: Die Baustelle soll niemand erst suchen müssen.
  const step = $derived(scene.site?.step.from ?? null);
  $effect(() => {
    if (step === null || !root || untrack(() => ui.placing)) return;
    const [pan, board] = [root.querySelector('.pan'), root.querySelector('.board')];
    if (!pan || !board) return;
    const [frame, sign] = [pan.getBoundingClientRect(), board.getBoundingClientRect()];
    pan.scrollLeft += sign.left + sign.width / 2 - (frame.left + frame.width / 2);
  });

  function show(side: BoatView): void {
    if (side === view) return;
    furnish.pick(null);
    ui.deck = side;
  }

  /** (x, y) ist die Mitte der Unterkante, in Prozent des Bilds. */
  const at = (x: number, y: number, width: number) => `left:${(x / scene.world) * 100}%;top:${(y / scene.height) * 100}%;width:${(width / scene.world) * 100}%`;
</script>

{#snippet yardParts(side: BoatView, front: boolean)}
  {#if scene.site}
    <svg class="parts" viewBox="0 0 {scene.world} {scene.height}" aria-hidden="true">
      {#each scene.site.step.parts.filter((part) => part.view === side && (part.front ?? false) === front) as { part, x, y, width }, i (i)}
        {@const art = parts.get(part)}
        {@const box = art && viewBoxOf(art)}
        {#if art && box}
          {@const height = (width * box.height) / box.width}
          <svg x={x - width / 2} y={y - height} {width} {height} viewBox={art.viewBox} overflow="visible" data-part={part}>{@html art.body}</svg>
        {/if}
      {/each}
    </svg>
  {/if}
{/snippet}

{#snippet scenery(art: SvgArt, front: boolean)}
  <div class="scenery" class:front style="--scols: {cols(widthOf(art))}" aria-hidden="true">
    {#key place}
      <svg viewBox={art.viewBox} preserveAspectRatio="xMidYMax slice" in:dissolve={{ fade: 'in' }} out:dissolve={{ fade: 'out' }}>{@html art.body}</svg>
    {/key}
  </div>
{/snippet}

{#snippet overlay()}
  <!-- Bleibt beim Rollen der Seite oben stehen. -->
  <div class="switch-row">
    <div class="switch" role="group" aria-label="Where to look">
      {#each BOAT_VIEWS as side (side)}
        <button type="button" class="plain" aria-pressed={view === side} aria-label={side !== view && has(side) ? `${NAMES[side]}, more spots there` : undefined} onclick={() => show(side)}>
          {NAMES[side]}
          <!-- Auch dort ist noch Platz für das Stück. -->
          {#if side !== view && has(side)}<span class="more" data-testid="more-spots"></span>{/if}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<Pan noun="boat" stop={place} style="--cols: {cols(scene.world)}; --height: {cols(scene.height)}" bind:root {overlay}>
  <div class="views" data-testid="boat-view" data-view={view} data-size={scene.width} data-step={scene.site?.step.from ?? null}>
    {#key view}
      {@const side = scene.sides[view]}
      <div class="view" transition:climb={{ side: view === 'deck' ? -1 : 1, still: ui.placing !== null }}>
        {@render scenery(view === 'deck' ? backdrop.art : chapter.boat.below, false)}
        <div class="berth">
          {@render yardParts(view, false)}
          <div class="hull" class:afloat={!scene.site} style="width:{(scene.width / scene.world) * 100}%;translate:0 {(-(scene.site?.step.lift ?? 0) / scene.height) * 100}%">
            <RoomView trip room={side.room} where={(id) => side.where.get(id)} {placed} {targets} selected={selected?.id ?? null} onspot={furnish.place} onpiece={furnish.pick} />
            {#if side.hatch}
              {@const { x, y, size } = side.hatch}
              <button
                type="button"
                class="plain hatch"
                data-testid="hatch"
                aria-label={view === 'deck' ? 'Go below deck' : 'Go up on deck'}
                style="left:{(x / scene.width) * 100}%;top:{((y - size / 2) / scene.height) * 100}%;width:{(size / scene.width) * 100}%;height:{(size / scene.height) * 100}%"
                onclick={() => show(other)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={view === 'deck' ? 'M6 9.500 12 15.500 18 9.500' : 'M6 14.500 12 8.500 18 14.500'} /></svg>
              </button>
            {/if}
          </div>
          {@render yardParts(view, true)}
          {#if scene.site}
            {@const { text, x, y } = scene.site.step.board}
            <!-- Die Tafel am Steg: Ihren Satz schreibt die App, damit er auf jedem Bildschirm lesbar ist. -->
            <p class="board" data-testid="yard-board" style={at(x, y, 168)}>{text}</p>
          {/if}
        </div>
        {#if view === 'deck' && backdrop.front}{@render scenery(backdrop.front, true)}{/if}
      </div>
    {/key}
  </div>
</Pan>

<PieceBar {furnish} {readonly} />

<style>
  /* Beide Ansichten sind gleich hoch und liegen übereinander wie zwei Stockwerke: Beim Wechsel fährt der Blick hinauf oder hinab. */
  .views {
    position: relative;
    height: calc(var(--col) * var(--height));
    /* Nur oben und unten: Zur Seite läuft die Landschaft im Querformat bis unter die Dynamic Island weiter. */
    overflow-x: visible;
    overflow-y: clip;
  }

  .view {
    position: absolute;
    inset: 0;
  }

  /* Im Hafen einer Werft ist das Bild breiter als das Boot: Es liegt links, rechts entsteht das neue Stück. */
  .berth {
    position: relative;
    width: calc(var(--col) * var(--cols));
    height: 100%;
    margin-inline: auto;
  }

  .hull {
    position: relative;
  }

  .parts {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }

  .scenery {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: calc(var(--col) * var(--scols));
    translate: -50% 0;
    pointer-events: none;
  }

  .scenery svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Wie hinter dem Bus: Der Abendhimmel von Home geht oben weich in die Landschaft über. */
  .scenery:not(.front)::after {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 72px;
    background: linear-gradient(to bottom, var(--dusk), color-mix(in srgb, var(--dusk) 55%, transparent) 40%, transparent);
  }

  .switch-row {
    position: sticky;
    top: 10px;
    z-index: 4;
    display: flex;
    justify-content: center;
    height: 0;
  }

  .switch {
    display: flex;
    height: calc(var(--tap) + 6px);
    padding: 3px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--cream) 92%, transparent);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--wood) 30%, transparent),
      var(--lift);
  }

  .switch button {
    position: relative;
    min-height: var(--tap);
    padding: 0 18px;
    border-radius: 999px;
    color: var(--petrol);
    font-weight: 700;
    white-space: nowrap;
  }

  .switch button[aria-pressed='true'] {
    background: var(--petrol);
    color: var(--cream);
  }

  .more {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--terracotta);
  }

  /* Die Luke ist gezeichnet; der Pfeil darauf zeigt, dass es hier weitergeht. */
  .hatch {
    position: absolute;
    translate: -50% -50%;
    display: grid;
    place-items: center;
    min-width: var(--tap);
    min-height: var(--tap);
    border-radius: 14px;
  }

  .hatch svg {
    width: 30px;
    height: 30px;
    padding: 4px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--cream) 90%, transparent);
    box-shadow: 0 0 0 2px var(--petrol);
    fill: none;
    stroke: var(--petrol);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  /* Eine Schiefertafel im Holzrahmen. */
  .board {
    position: absolute;
    translate: -50% -100%;
    min-width: 150px;
    margin: 0;
    padding: 8px 12px 9px;
    border: 4px solid color-mix(in srgb, var(--wood) 80%, var(--cream));
    border-radius: 8px;
    background: color-mix(in srgb, var(--petrol) 50%, var(--ink));
    box-shadow: var(--lift);
    color: var(--cream);
    font-family: var(--font-title);
    font-size: 1rem;
    line-height: 1.3;
    text-align: center;
    text-wrap: balance;
  }
</style>
