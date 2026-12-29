<script lang="ts">
  // Die Leiste unter dem Haus, dem Bus oder dem Boot: welches Stück gerade einen Platz sucht oder welches angetippt ist.
  import PieceArt from '../../components/PieceArt.svelte';
  import type { Furnishing } from '../../lib/furnish.svelte.ts';
  import { ui } from '../../lib/ui.svelte.ts';

  let { furnish, readonly }: { furnish: Furnishing; readonly: boolean } = $props();
  const { placing, targets, selected } = $derived(furnish);
</script>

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
    <button type="button" class="quiet" onclick={() => furnish.pick(null)}>Done</button>
  </div>
{/if}

<style>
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
