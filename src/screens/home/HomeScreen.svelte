<script lang="ts">
  // Home: wer hier wohnt, wie weit das Kapitel ist, der nächste Schritt im Haus – und das Haus selbst.
  // Oben liegt der Abendhimmel; die Meilensteine hängen als Laternen an einer Schnur, erreichte leuchten.
  // Auf einer Reise tritt die Karte an die Stelle der Laternen und der Bus an die des Hauses; Postkarten und
  // Tagebuch öffnen sich von hier.
  import { type Chapter, isTrip } from '../../../shared/content-schema.ts';
  import { type HouseView, otherSlot } from '../../../shared/model.ts';
  import InviteCode from '../../components/InviteCode.svelte';
  import { content } from '../../lib/content.ts';
  import { type Move, nextMilestone, pastChapters } from '../../lib/house.ts';
  import { peek } from '../../lib/motion.ts';
  import { session } from '../../lib/session.svelte.ts';
  import { arrival, currentLeg, legsOf, nameInText } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import House from './House.svelte';
  import Lanterns from './Lanterns.svelte';
  import MoveCard from './MoveCard.svelte';
  import TripMap from './TripMap.svelte';

  let { view, chapter, move }: { view: HouseView; chapter: Chapter; move: Move | null } = $props();

  const me = $derived(view.players[view.you]);
  const partner = $derived(view.players[otherSlot(view.you)]);
  const done = $derived(view.done.length);
  const upcoming = $derived(nextMilestone(view, chapter));
  const past = $derived(pastChapters(view, content));

  // Nur auf einer Reise: wo das Paar ist und ob eine neue Postkarte wartet.
  const trip = $derived(isTrip(chapter) ? chapter : null);
  const legs = $derived(trip ? legsOf(trip) : []);
  // Vor der ersten Aufgabe steht der Bus am Start.
  const leg = $derived(trip ? (currentLeg(view, trip) ?? legs[0] ?? null) : null);
  const postcard = $derived(arrival(view, chapter, session.settings.postcardsSeen));
  const openJournal = (stop: number) => (ui.journal = { chapter: view.chapter, stop });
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
          {#if trip}
            <p class="note" data-testid="progress">
              {[`Stop ${(leg?.index ?? 0) + 1} of ${legs.length}`, leg?.stop.name, upcoming !== null ? `next gift after task ${upcoming}` : null].filter(Boolean).join(' · ')}
            </p>
          {:else}
            <p class="note" data-testid="progress">
              {done === 0 ? 'No tasks done yet' : `${done} ${done === 1 ? 'task' : 'tasks'} done together`}{#if upcoming !== null}&nbsp;· next gift at {upcoming}{/if}
            </p>
            <Lanterns milestones={chapter.milestones} lit={(milestone) => done >= milestone} />
          {/if}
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
        {#if trip}
          <div class="journal-row">
            {#if postcard}
              <button type="button" class="plain postcard-hint" data-testid="postcard-hint" in:peek|global onclick={() => openJournal(postcard.index)}>
                <svg class="card" viewBox="0 0 64 44" aria-hidden="true">
                  <rect class="paper" x="2" y="2" width="60" height="40" rx="4" />
                  <rect class="stamp" x="43" y="8" width="13" height="16" rx="2" />
                  <path class="lines" d="M10 15h24M10 22h24M10 29h16" />
                </svg>
                <span>A postcard from {nameInText(postcard.stop)}</span>
              </button>
            {/if}
            <button type="button" class="quiet outline" data-testid="journal-button" onclick={() => leg && openJournal(leg.index)} disabled={!leg}>Travel journal</button>
          </div>
        {/if}
        {#if move}
          <MoveCard {view} {chapter} {move} />
        {/if}
      {:else if me}
        <InviteCode name={me.name} code={view.pairingCode} />
      {/if}
    </div>
    {#if trip && me && partner}
      <div class="chart-wrap">
        <TripMap chapter={trip} record={view} onstop={openJournal} />
      </div>
    {/if}
  </div>
  <House built={view} {chapter} players={view.players} backdrop={leg?.stop.art ?? null} stop={leg?.stop.id ?? null} />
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

  .journal-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
  }

  /* Umriss auf dem Abendhimmel, wie der Rückweg im alten Haus. */
  .outline {
    background: transparent;
    color: var(--cream);
    box-shadow: inset 0 0 0 2px var(--cream-deep);
  }

  /* Eine Postkarte schaut aus dem Hinweis hervor: leicht gedreht, mit Briefmarke und Zeilen. */
  .postcard-hint {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 16px 4px 10px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--cream) 14%, transparent);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--lantern) 55%, transparent),
      0 0 20px -6px color-mix(in srgb, var(--lantern) 60%, transparent);
    color: var(--cream);
    font-weight: 700;
    line-height: 1.25;
  }

  .card {
    flex: none;
    width: 52px;
    height: 36px;
    rotate: -6deg;
  }

  .card .paper {
    fill: var(--cream);
    stroke: var(--lantern);
    stroke-width: 2;
  }

  .card .stamp {
    fill: var(--terracotta);
  }

  .card .lines {
    fill: none;
    stroke: var(--ink-soft);
    stroke-width: 2;
    stroke-linecap: round;
  }

  /* Die Karte der Reise liegt als Blatt auf dem Abendhimmel. */
  .chart-wrap {
    padding: 8px calc(var(--safe-right) + 20px) 26px calc(var(--safe-left) + 20px);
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
