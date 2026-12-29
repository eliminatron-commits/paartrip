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
  import { type Built, furnishing } from '../../lib/furnish.svelte.ts';
  import { dissolve } from '../../lib/motion.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import MemoryWall from './MemoryWall.svelte';
  import Pan from './Pan.svelte';
  import PieceBar from './PieceBar.svelte';
  import RoomView from './RoomView.svelte';

  interface Props {
    built: Built;
    chapter: Chapter;
    players: HouseView['players'];
    readonly?: boolean;
    /** Die Landschaft hinter dem Bus (Reise); ohne sie ist es ein Haus. */
    backdrop?: SvgArt | null;
    /** Der Halt, zu dem die Landschaft gehört: Wechselt er, blendet die neue Landschaft über. */
    stop?: string | null;
  }
  let { built, chapter, players, readonly = false, backdrop = null, stop = null }: Props = $props();

  const furnish = furnishing(() => ({ built, chapter, readonly }));
  const { placed, targets, selected } = $derived(furnish);
  const indoor = $derived(chapter.rooms.filter((room) => !room.outdoor));
  const outdoor = $derived(chapter.rooms.filter((room) => room.outdoor));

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
</script>

{#if backdrop}
  <!-- Der Bus: Räume ohne Fugen übereinander, dahinter die Landschaft. Der Wischbereich schneidet ab, was über den Rand ragt. -->
  <Pan noun="bus" {stop} style="--cols: {busCols}; --scols: {sceneryCols}" bind:root={house}>
    <div class="scenery" aria-hidden="true">
      {#key stop}
        <svg viewBox={backdrop.viewBox} preserveAspectRatio="xMidYMax slice" in:dissolve={{ fade: 'in' }} out:dissolve={{ fade: 'out' }}>{@html backdrop.body}</svg>
      {/key}
    </div>
    <div class="stage">
      {#each chapter.rooms as room (room.id)}
        <RoomView trip {room} {placed} {targets} selected={selected?.id ?? null} onspot={furnish.place} onpiece={furnish.pick} />
      {/each}
    </div>
  </Pan>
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
          <RoomView {room} {placed} {targets} selected={selected?.id ?? null} onspot={furnish.place} onpiece={furnish.pick} />
        {/each}
        <div class="plinth"></div>
      </div>
    </div>
    <div class="yard">
      {#each outdoor as room (room.id)}
        <div class="outside">
          <RoomView {room} {placed} {targets} selected={selected?.id ?? null} onspot={furnish.place} onpiece={furnish.pick} />
        </div>
      {/each}
    </div>
  </div>
{/if}

<PieceBar {furnish} {readonly} />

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
</style>
