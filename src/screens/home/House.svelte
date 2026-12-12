<script lang="ts">
  // Das Haus im Querschnitt: Dach (chapter.roof), Galerie der Erinnerungsstücke, die Räume des Kapitels von oben nach unten,
  // darunter, was draußen liegt. Sucht ein Stück seinen Platz (ui.placing), leuchten die passenden freien
  // Plätze; sonst lässt sich ein platziertes Stück antippen und umstellen.
  // `readonly` ist das Haus eines abgeschlossenen Kapitels: nichts leuchtet, nichts lässt sich umstellen,
  // ein angetipptes Stück nennt nur seinen Namen.
  // Mit `backdrop` (Reise) ist es der Bus: kein Dach, keine Galerie, kein Garten – die Räume liegen ohne Fugen
  // übereinander, dahinter die Landschaft des Halts, die mit jedem Halt überblendet. Der Bus ist meist breiter als
  // der Bildschirm und lässt sich seitlich wischen; die Seite selbst rollt weiter nur senkrecht.
  import { busSize, type Chapter, type SvgArt, TRIP, viewBoxOf } from '../../../shared/content-schema.ts';
  import type { HouseView } from '../../../shared/model.ts';
  import { moveSpotsFor, placeSpotsFor } from '../../../shared/rules.ts';
  import PieceArt from '../../components/PieceArt.svelte';
  import { playSound } from '../../lib/audio.ts';
  import { pieceMap } from '../../lib/house.ts';
  import { dissolve } from '../../lib/motion.ts';
  import { dispatch } from '../../lib/session.svelte.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import MemoryWall from './MemoryWall.svelte';
  import RoomView from './RoomView.svelte';

  interface Props {
    /** Was in diesem Kapitel gebaut ist: bei einem abgeschlossenen Kapitel ohne Bauzüge (`buildTurns: []`). */
    built: Pick<HouseView, 'done' | 'placements' | 'milestones' | 'buildTurns'>;
    chapter: Chapter;
    players: HouseView['players'];
    readonly?: boolean;
    /** Die Landschaft hinter dem Bus (Reise); ohne sie ist es ein Haus. */
    backdrop?: SvgArt | null;
    /** Der Halt, zu dem die Landschaft gehört: Wechselt er, blendet die neue Landschaft über. */
    stop?: string | null;
  }
  let { built, chapter, players, readonly = false, backdrop = null, stop = null }: Props = $props();

  const pieces = $derived(pieceMap(chapter));
  const placed = $derived(new Map(built.placements.flatMap((p) => (pieces.has(p.pieceId) ? [[p.spotId, pieces.get(p.pieceId)!] as const] : []))));
  const indoor = $derived(chapter.rooms.filter((room) => !room.outdoor));
  const outdoor = $derived(chapter.rooms.filter((room) => room.outdoor));

  const placing = $derived(!readonly && ui.placing ? (pieces.get(ui.placing.pieceId) ?? null) : null);
  // Welche Plätze leuchten, sagen die Spielregeln: Ein ausstehendes Dekostück behält seinen Platz, beim Umstellen
  // auch der offene Bauzug.
  const targets = $derived.by(() => {
    if (!placing || !ui.placing) return new Set<string>();
    const spots = ui.placing.kind === 'turn' ? placeSpotsFor(placing, built, chapter) : moveSpotsFor(placing, built, chapter);
    return new Set(spots.map((spot) => spot.id));
  });

  let selectedId = $state<string | null>(null);
  // Nur was noch im Haus steht, kann ausgewählt sein.
  const selected = $derived(selectedId !== null && built.placements.some((p) => p.pieceId === selectedId) ? (pieces.get(selectedId) ?? null) : null);

  // Der Bus in Spalten: Eine Spalte (TRIP.minBusWidth Einheiten) ist so breit wie der Bildschirm, höchstens 520 px –
  // wie ein Hausraum. Gerechnet wird nur mit den viewBoxen der Räume und der Landschaft.
  const bus = $derived(busSize(chapter.rooms));
  const busCols = $derived(bus.width / TRIP.minBusWidth);
  const sceneryCols = $derived(((backdrop ? viewBoxOf(backdrop)?.width : null) ?? bus.width + 2 * TRIP.busLeft) / TRIP.minBusWidth);

  let house = $state<HTMLElement | null>(null);
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Die leuchtenden Plätze können außerhalb des sichtbaren Bereichs liegen: zum ersten hinrollen – im Bus auch seitlich.
  $effect(() => {
    if (readonly || !ui.placing || !house) return;
    house.querySelector('.target')?.scrollIntoView({ block: 'center', inline: backdrop ? 'center' : 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  });

  // Der Wischbereich des Busses: Wo es weitergeht, zeigen ein weicher Rand und ein Knopf.
  let pan = $state<HTMLElement | null>(null);
  let more = $state({ left: false, right: false });
  function measure(): void {
    if (!pan) return;
    more = { left: pan.scrollLeft > 4, right: pan.scrollLeft + pan.clientWidth < pan.scrollWidth - 4 };
  }
  $effect(() => {
    if (!pan) return;
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(pan);
    if (pan.firstElementChild) watcher.observe(pan.firstElementChild);
    return () => watcher.disconnect();
  });
  /** Rollt um etwa eine Bildschirmbreite; bei "Bewegung reduzieren" sofort. */
  function push(direction: -1 | 1): void {
    pan?.scrollBy({ left: direction * pan.clientWidth * 0.85, behavior: calm() ? 'auto' : 'smooth' });
  }

  async function place(spotId: string): Promise<void> {
    const intent = ui.placing;
    if (!intent) return;
    ui.placing = null;
    selectedId = null;
    playSound('place');
    await dispatch(intent.kind === 'turn' ? { type: 'build.place', turn: intent.turn, spotId } : { type: 'piece.move', pieceId: intent.pieceId, spotId });
  }
</script>

{#if backdrop}
  <!-- Der Bus: Räume ohne Fugen übereinander, dahinter die Landschaft. Der Wischbereich schneidet ab, was über den Rand ragt. -->
  <div class="trip" bind:this={house} data-testid="bus" data-stop={stop}>
    {#if more.left || more.right}
      <!-- Die Knöpfe bleiben beim Rollen der Seite auf halber Höhe des Bildschirms. -->
      <div class="nav">
        {#if more.left}<button type="button" class="plain nudge left" aria-label="Scroll the bus left" onclick={() => push(-1)}>‹</button>{/if}
        {#if more.right}<button type="button" class="plain nudge right" aria-label="Scroll the bus right" onclick={() => push(1)}>›</button>{/if}
      </div>
      {#if more.left}<div class="fade left" aria-hidden="true"></div>{/if}
      {#if more.right}<div class="fade right" aria-hidden="true"></div>{/if}
    {/if}
    <div class="pan" bind:this={pan} onscroll={measure} data-testid="bus-pan">
      <div class="world" style="--cols: {busCols}; --scols: {sceneryCols}">
        <div class="scenery" aria-hidden="true">
          {#key stop}
            <svg viewBox={backdrop.viewBox} preserveAspectRatio="xMidYMax slice" in:dissolve={{ fade: 'in' }} out:dissolve={{ fade: 'out' }}>{@html backdrop.body}</svg>
          {/key}
        </div>
        <div class="stage">
          {#each chapter.rooms as room (room.id)}
            <RoomView trip {room} {placed} {targets} selected={selected?.id ?? null} onspot={place} onpiece={(id) => (selectedId = selectedId === id ? null : id)} />
          {/each}
        </div>
      </div>
      <!-- Im Querformat rollt der Bus bis unter Uhr bzw. Dynamic Island (Safe Area links und rechts). Was dort liegt, ist nur
           zu sehen, nicht anzutippen: Die Wächter fangen den Tipp ab. Im Hochformat sind sie 0 breit. Sie liegen im
           Wischbereich, damit sich der Bus auch von dort wischen lässt. -->
      <div class="guards" aria-hidden="true">
        <div class="guard left"></div>
        <div class="guard right"></div>
      </div>
    </div>
  </div>
{:else}
  {#if chapter.roof}
    <!-- Das Dach vor dem Abendhimmel: Der Himmel ist Sache der App, die Zeichnung kommt aus dem Kapitel. -->
    <div class="crown" aria-hidden="true">
      <svg viewBox={chapter.roof.viewBox}>{@html chapter.roof.body}</svg>
    </div>
  {/if}
  <!-- Neben dem Haus (nur im Querformat und auf breiten Bildschirmen zu sehen): Der Abend wird zur Nacht, unten liegen Hügel. -->
  <div class="grounds" bind:this={house}>
    <div class="evening">
      <div class="house">
        <MemoryWall done={built.done} {chapter} {players} />
        {#each indoor as room (room.id)}
          <RoomView {room} {placed} {targets} selected={selected?.id ?? null} onspot={place} onpiece={(id) => (selectedId = selectedId === id ? null : id)} />
        {/each}
        <div class="plinth"></div>
      </div>
    </div>
    <div class="yard">
      {#each outdoor as room (room.id)}
        <div class="outside">
          <RoomView {room} {placed} {targets} selected={selected?.id ?? null} onspot={place} onpiece={(id) => (selectedId = selectedId === id ? null : id)} />
        </div>
      {/each}
    </div>
  </div>
{/if}

{#if placing}
  <div class="bar" role="status" data-testid="placing-bar">
    <span class="thumb"><PieceArt art={placing.art} /></span>
    <p>
      {#if targets.size > 0}
        Tap a glowing spot for the {placing.name.toLowerCase()}.
      {:else}
        No free spot fits the {placing.name.toLowerCase()} right now. Move another piece to make room.
      {/if}
    </p>
    <button type="button" class="quiet" onclick={() => (ui.placing = null)}>Cancel</button>
  </div>
{:else if selected}
  <div class="bar" data-testid="piece-bar">
    <span class="thumb"><PieceArt art={selected.art} /></span>
    <p>
      <strong>{selected.name}</strong>
      {#if selected.nameVi}<span class="vi" lang="vi">{selected.nameVi}</span>{/if}
    </p>
    {#if !readonly}
      <button type="button" onclick={() => (ui.placing = { kind: 'move', pieceId: selected.id })}>Move</button>
    {/if}
    <button type="button" class="quiet" onclick={() => (selectedId = null)}>Done</button>
  </div>
{/if}

<style>
  .house,
  .outside {
    width: 100%;
    /* Im Querformat und auf breiten Bildschirmen bleibt das Haus handlich. */
    max-width: 520px;
    margin-inline: auto;
  }

  .house {
    position: relative;
    container-type: inline-size;
  }

  /*
   * Neben dem Haus: Unter der Traufe glimmt das Abendrot nach, nach unten wird es Nacht mit ein paar Sternen;
   * auf Höhe des Sockels liegen dunkle Hügel, die in den Boden neben dem Garten übergehen.
   */
  .evening {
    --ground: color-mix(in srgb, var(--sage-deep) 45%, var(--ink));
    background:
      radial-gradient(ellipse 34% 70px at 6% 100%, var(--ground) 97%, transparent 100%),
      radial-gradient(ellipse 26% 52px at 30% 100%, var(--ground) 97%, transparent 100%),
      radial-gradient(ellipse 30% 64px at 72% 100%, var(--ground) 97%, transparent 100%),
      radial-gradient(ellipse 36% 76px at 97% 100%, var(--ground) 97%, transparent 100%),
      radial-gradient(1.4px 1.4px at 5% 46%, var(--cream) 50%, transparent 52%),
      radial-gradient(1.2px 1.2px at 13% 61%, var(--cream-deep) 50%, transparent 52%),
      radial-gradient(1.6px 1.6px at 9% 78%, var(--cream) 50%, transparent 52%),
      radial-gradient(1.2px 1.2px at 17% 88%, var(--cream-deep) 50%, transparent 52%),
      radial-gradient(1.4px 1.4px at 86% 52%, var(--cream) 50%, transparent 52%),
      radial-gradient(1.2px 1.2px at 94% 66%, var(--cream-deep) 50%, transparent 52%),
      radial-gradient(1.6px 1.6px at 90% 83%, var(--cream) 50%, transparent 52%),
      radial-gradient(1.2px 1.2px at 82% 92%, var(--cream-deep) 50%, transparent 52%),
      linear-gradient(to bottom, var(--afterglow), var(--mauve) 22%, var(--dusk) 52%, var(--petrol) 82%);
  }

  /* Der Boden neben dem Garten – und im Hochformat der schmale Streifen zwischen Haus und Garten. */
  .yard {
    /* Der Abstand über dem Garten bleibt im Hof, statt durch ihn hindurchzufallen. */
    display: flow-root;
    /* Glühwürmchen über dem Boden; der Garten selbst hat seine eigenen. */
    background:
      radial-gradient(5px 5px at 7% 24%, var(--lantern) 25%, transparent),
      radial-gradient(4px 4px at 15% 58%, var(--lantern) 25%, transparent),
      radial-gradient(5px 5px at 4% 82%, var(--lantern) 25%, transparent),
      radial-gradient(4px 4px at 88% 34%, var(--lantern) 25%, transparent),
      radial-gradient(5px 5px at 95% 64%, var(--lantern) 25%, transparent),
      radial-gradient(4px 4px at 84% 86%, var(--lantern) 25%, transparent), linear-gradient(to bottom, color-mix(in srgb, var(--sage-deep) 45%, var(--ink)), color-mix(in srgb, var(--sage-deep) 30%, var(--ink)));
  }

  /* Ist neben dem Haus Platz, scheint sein warmes Licht in die Nacht hinaus. */
  @media (min-width: 560px) {
    .house {
      box-shadow:
        0 0 60px 6px color-mix(in srgb, var(--lantern) 26%, transparent),
        0 0 140px 30px color-mix(in srgb, var(--afterglow) 14%, transparent);
    }

    .outside {
      box-shadow: 0 0 50px 4px color-mix(in srgb, var(--lantern) 12%, transparent);
    }
  }

  /*
   * Der Bus: Eine Spalte (400 Einheiten) ist so breit wie der Bildschirm, höchstens 520 px; der Bus ist mehrere
   * Spalten breit und liegt in einem waagerecht wischbaren Bereich ohne Leiste. Der Bereich reicht bis an den Rand
   * des Bildschirms (die Landschaft läuft auch unter der Safe Area durch), an den Enden hält ein Innenabstand in der
   * Breite der Safe Area den Bus und seine Plätze aus ihr heraus. Ist der Bildschirm breiter als der Bus, steht er
   * mittig. Die Landschaft liegt deckungsgleich dahinter, ragt über beide Enden hinaus und wird vom Bereich
   * abgeschnitten; jenseits von ihr füllt der Boden.
   */
  .trip {
    position: relative;
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
  }

  .pan {
    display: grid;
    container-type: inline-size;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }

  .pan::-webkit-scrollbar {
    display: none;
  }

  .world {
    --col: min(100cqw - var(--safe-left) - var(--safe-right), 520px);
    grid-area: 1 / 1;
    position: relative;
    box-sizing: content-box;
    width: max(100cqw - var(--safe-left) - var(--safe-right), calc(var(--col) * var(--cols)));
    padding-inline: var(--safe-left) var(--safe-right);
    /* clip statt hidden: Mit hidden wäre .world selbst ein Scroll-Container, und scrollIntoView beim Platzieren
       rollte ihn ein Stück – danach bliebe der linke Teil des Busses abgeschnitten. Rollen soll nur .pan. */
    overflow: clip;
  }

  .stage {
    position: relative;
    width: calc(var(--col) * var(--cols));
    margin-inline: auto;
  }

  .scenery {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: calc(var(--col) * var(--scols));
    translate: -50% 0;
  }

  .scenery svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  /*
   * Der Abendhimmel von Home endet über dem Bus in --dusk; jede Landschaft beginnt mit ihrem eigenen Himmel. Ein
   * weicher Übergang am oberen Rand verbindet beide, statt einer waagerechten Kante. Er liegt über der Landschaft
   * (auch beim Überblenden), aber unter dem Bus.
   */
  .scenery::after {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 56px;
    background: linear-gradient(to bottom, var(--dusk), color-mix(in srgb, var(--dusk) 55%, transparent) 40%, transparent);
    pointer-events: none;
  }

  /* Wo es weitergeht: ein weicher Rand und ein runder Knopf auf halber Höhe des Bildschirms. */
  .nav {
    position: sticky;
    top: 40%;
    z-index: 4;
    height: 0;
  }

  .nudge {
    position: absolute;
    top: calc(var(--tap) / -2);
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--cream) 90%, transparent);
    box-shadow:
      0 0 0 2px var(--petrol),
      var(--lift);
    color: var(--petrol);
    font-size: 1.9rem;
    line-height: 1;
  }

  .nudge.left {
    left: calc(var(--safe-left) + 8px);
  }

  .nudge.right {
    right: calc(var(--safe-right) + 8px);
  }

  /* Liegt über dem Bus, bleibt beim Wischen stehen und lässt alles außer den beiden Wächtern durch. */
  .guards {
    grid-area: 1 / 1;
    justify-self: start;
    position: sticky;
    left: 0;
    z-index: 2;
    width: 100cqw;
    pointer-events: none;
  }

  .guard {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: auto;
  }

  .guard.left {
    left: 0;
    width: var(--safe-left);
  }

  .guard.right {
    right: 0;
    width: var(--safe-right);
  }

  .fade {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 3;
    width: 56px;
    pointer-events: none;
    /* Oben läuft der Rand in den Himmel aus, sonst stünde dort eine waagerechte Kante. */
    mask-image: linear-gradient(to bottom, transparent, var(--ink) 96px);
  }

  /* Der Rand beginnt am Bildschirmrand, nicht erst hinter der Safe Area – sonst stünde dort eine harte Kante. */
  .fade.left {
    left: 0;
    width: calc(var(--safe-left) + 56px);
    background: linear-gradient(to right, color-mix(in srgb, var(--ink) 50%, transparent), transparent);
  }

  .fade.right {
    right: 0;
    width: calc(var(--safe-right) + 56px);
    background: linear-gradient(to left, color-mix(in srgb, var(--ink) 50%, transparent), transparent);
  }

  /* Setzt den Himmel von Home fort: von der Dämmerung ins Abendrot an der Traufe. */
  .crown {
    background: linear-gradient(to bottom, var(--dusk), var(--mauve) 58%, var(--afterglow));
  }

  .crown svg {
    display: block;
    width: 100%;
    max-width: 520px;
    margin: 0 auto;
  }

  /* Sockel: schließt das Haus nach unten ab. */
  .plinth {
    height: 10px;
    background: var(--petrol);
  }

  .outside {
    position: relative;
    margin-top: 14px;
    overflow: hidden;
    border-radius: var(--radius) var(--radius) 0 0;
  }

  /* Bleibt beim Rollen durch das Haus unten stehen. */
  .bar {
    position: sticky;
    bottom: 12px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 12px calc(var(--safe-right) + 12px) 0 calc(var(--safe-left) + 12px);
    padding: 8px 10px;
    border-radius: 18px;
    background: var(--cream);
    box-shadow:
      0 0 0 2px var(--petrol),
      0 6px 20px color-mix(in srgb, var(--ink) 30%, transparent);
  }

  .bar p {
    flex: 1;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }

  .thumb {
    flex: none;
    width: 44px;
    height: 44px;
  }
</style>
