<script lang="ts">
  // Das Haus im Querschnitt: Dach (chapter.roof), Galerie der Erinnerungsstücke, die Räume des Kapitels von oben nach unten,
  // darunter, was draußen liegt. Sucht ein Stück seinen Platz (ui.placing), leuchten die passenden freien
  // Plätze; sonst lässt sich ein platziertes Stück antippen und umstellen.
  // `readonly` ist das Haus eines abgeschlossenen Kapitels: nichts leuchtet, nichts lässt sich umstellen,
  // ein angetipptes Stück nennt nur seinen Namen.
  import type { Chapter } from '../../../shared/content-schema.ts';
  import type { HouseView } from '../../../shared/model.ts';
  import { moveSpotsFor, placeSpotsFor } from '../../../shared/rules.ts';
  import PieceArt from '../../components/PieceArt.svelte';
  import { playSound } from '../../lib/audio.ts';
  import { pieceMap } from '../../lib/house.ts';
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
  }
  let { built, chapter, players, readonly = false }: Props = $props();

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

  let house = $state<HTMLElement | null>(null);
  // Die leuchtenden Plätze können außerhalb des sichtbaren Bereichs liegen: zum ersten hinrollen.
  $effect(() => {
    if (readonly || !ui.placing || !house) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    house.querySelector('.target')?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  });

  async function place(spotId: string): Promise<void> {
    const intent = ui.placing;
    if (!intent) return;
    ui.placing = null;
    selectedId = null;
    playSound('place');
    await dispatch(intent.kind === 'turn' ? { type: 'build.place', turn: intent.turn, spotId } : { type: 'piece.move', pieceId: intent.pieceId, spotId });
  }
</script>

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
