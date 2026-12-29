<script lang="ts">
  // Die Türen zu den abgeschlossenen Kapiteln: ein ruhiger Knopf je Kapitel, auf dem Abendhimmel. Für Home und für den
  // Fall, dass die App das laufende Kapitel noch nicht kennt (WaitingHome).
  import type { PastEntry } from '../../lib/house.ts';
  import { placeNoun } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';

  let { past }: { past: PastEntry[] } = $props();
  const WHAT = { house: 'Our old home', bus: 'Our trip together', boat: 'Our voyage together' };
</script>

{#if past.length > 0}
  <!-- Erst wenn ein Kapitel abgeschlossen ist, gibt es hier etwas zu besuchen. -->
  <ul class="past">
    {#each past as { record, chapter: earlier } (record.number)}
      <li>
        <button type="button" class="plain visit" data-testid="past-chapter" onclick={() => (ui.pastChapter = record.number)}>
          <span class="visit-title">{earlier.title}</span>
          <span class="visit-sub">{WHAT[placeNoun(earlier)]}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .past {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }

  .visit {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    padding: 6px 16px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--cream) 12%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cream) 35%, transparent);
    color: var(--cream);
    line-height: 1.25;
  }

  .visit-title {
    font-weight: 700;
  }

  .visit-sub {
    color: var(--cream-deep);
    font-size: 0.85rem;
  }
</style>
