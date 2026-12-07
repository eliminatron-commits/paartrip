<script lang="ts">
  // Die zuletzt erledigte Notiz- oder Foto-Aufgabe mit allen Beiträgen – der eigene zuerst. Sie bleibt auf Today
  // stehen, bis die nächste Aufgabe erledigt ist (lastShared in src/lib/tasks.ts); ins Reisetagebuch kommt sie in Phase 10.
  import type { Shared } from '../../lib/tasks.ts';
  import Photo from './Photo.svelte';

  let { shared, you }: { shared: Shared; you: string } = $props();
</script>

<section class="panel" aria-label={shared.title} data-testid="shared" data-task={shared.taskId}>
  <p class="eyebrow">{shared.kind === 'photo' ? 'Your photos' : 'Your notes'}</p>
  <h2>{shared.title}</h2>
  {#each shared.entries as entry (entry.slot)}
    <div class="entry" data-testid="shared-entry" data-slot={entry.slot}>
      <p class="who">{entry.slot === you ? 'You' : entry.name}</p>
      {#if entry.photo}<Photo photo={entry.photo} alt={entry.slot === you ? 'Your photo' : `${entry.name}'s photo`} />{/if}
      {#if entry.text}<p class="text">{entry.text}</p>{/if}
    </div>
  {/each}
</section>

<style>
  .entry {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--cream);
  }

  .entry + .entry {
    margin-top: 14px;
  }

  .who {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-weight: 700;
  }

  .text {
    margin: 0;
    font-family: var(--font-title);
    font-size: 1.15rem;
    color: var(--petrol);
    white-space: pre-line;
  }
</style>
