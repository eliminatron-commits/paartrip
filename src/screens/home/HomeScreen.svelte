<script lang="ts">
  // Home: wer hier wohnt, wie weit das Kapitel ist, der nächste Schritt im Haus – und das Haus selbst.
  // Oben liegt der Abendhimmel; die Meilensteine hängen als Laternen an einer Schnur, erreichte leuchten.
  import type { Chapter } from '../../../shared/content-schema.ts';
  import { type HouseView, otherSlot } from '../../../shared/model.ts';
  import InviteCode from '../../components/InviteCode.svelte';
  import { content } from '../../lib/content.ts';
  import { type Move, nextMilestone, pastChapters } from '../../lib/house.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import House from './House.svelte';
  import Lanterns from './Lanterns.svelte';
  import MoveCard from './MoveCard.svelte';

  let { view, chapter, move }: { view: HouseView; chapter: Chapter; move: Move | null } = $props();

  const me = $derived(view.players[view.you]);
  const partner = $derived(view.players[otherSlot(view.you)]);
  const done = $derived(view.done.length);
  const upcoming = $derived(nextMilestone(view, chapter));
  const past = $derived(pastChapters(view, content));
</script>

<div class="home">
  <div class="sky">
    <div class="page">
      {#if me && partner}
        <section class="intro" aria-labelledby="home-title">
          <h2 id="home-title" data-testid="house-names">{me.name} &amp; {partner.name}</h2>
          <p class="chapter">
            <span class="eyebrow">Chapter {chapter.number}</span>
            {chapter.title} · <span class="vi" lang="vi">{chapter.titleVi}</span>
          </p>
          <p class="note" data-testid="progress">
            {done === 0 ? 'No tasks done yet' : `${done} ${done === 1 ? 'task' : 'tasks'} done together`}{#if upcoming !== null}&nbsp;· next gift at {upcoming}{/if}
          </p>
          <Lanterns milestones={chapter.milestones} lit={(milestone) => done >= milestone} />
          {#if past.length > 0}
            <!-- Erst wenn ein Kapitel abgeschlossen ist, gibt es hier etwas zu besuchen. -->
            <ul class="past">
              {#each past as { record, chapter: earlier } (record.number)}
                <li>
                  <button type="button" class="plain visit" data-testid="past-chapter" onclick={() => (ui.pastChapter = record.number)}>
                    <span class="visit-title">{earlier.title}</span>
                    <span class="visit-sub">{earlier.kind === 'house' ? 'Our old home' : 'Our trip together'}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
        {#if move}
          <MoveCard {view} {chapter} {move} />
        {/if}
      {:else if me}
        <InviteCode name={me.name} code={view.pairingCode} />
      {/if}
    </div>
  </div>
  <House built={view} {chapter} players={view.players} />
</div>

<style>
  .home {
    /* Platz unter dem Garten, damit die Leiste zum Platzieren nichts verdeckt. */
    padding-bottom: 20px;
    /* Wie der Boden am Ende des Gartens (House: .yard). */
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
  }

  /* Abendhimmel: schließt oben an die Kopfleiste an, unten an den Himmel über dem Dach (House). Dazu ein paar Sterne. */
  .sky {
    background:
      var(--stars),
      linear-gradient(to bottom, var(--petrol), var(--dusk));
  }

  .sky .page {
    padding-top: 8px;
    padding-bottom: 8px;
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--cream);
  }

  .intro h2 {
    color: var(--cream);
    font-size: 1.8rem;
  }

  .chapter {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 8px;
  }

  .intro .eyebrow,
  .intro .note {
    color: var(--cream-deep);
  }

  .intro .vi {
    color: var(--lantern);
  }

  /* Abgeschlossene Kapitel: ein ruhiger Knopf je Kapitel unter den Laternen. */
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
