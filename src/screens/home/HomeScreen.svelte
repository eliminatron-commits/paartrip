<script lang="ts">
  // Home: wer hier wohnt, wie weit das Kapitel ist, der nächste Schritt im Haus – und das Haus selbst.
  // Oben liegt der Abendhimmel; die Meilensteine hängen als Laternen an einer Schnur, erreichte leuchten.
  // Auf einer Reise tritt die Karte an die Stelle der Laternen und der Bus oder das Boot an die des Hauses; Postkarten,
  // Begegnungen im Hafen und Tagebuch öffnen sich von hier.
  import { type Chapter, type Content, isTrip } from '../../../shared/content-schema.ts';
  import { type HouseView, otherSlot } from '../../../shared/model.ts';
  import FilmIcon from '../../components/FilmIcon.svelte';
  import InviteCode from '../../components/InviteCode.svelte';
  import { filmOffer } from '../../film/due.ts';
  import { noted } from '../../film/seen.ts';
  import Sheet from '../../components/Sheet.svelte';
  import { hasBoat, meetingKey, meetingOffer } from '../../lib/boat.ts';
  import { type Move, nextMilestone, pastChapters } from '../../lib/house.ts';
  import { peek } from '../../lib/motion.ts';
  import { session, updateSettings } from '../../lib/session.svelte.ts';
  import { arrival, atSea, currentLeg, legsOf, nameInText } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import Boat from './Boat.svelte';
  import House from './House.svelte';
  import Lanterns from './Lanterns.svelte';
  import MoveCard from './MoveCard.svelte';
  import PastChapters from './PastChapters.svelte';
  import TripMap from './TripMap.svelte';

  let { view, chapter, content, move }: { view: HouseView; chapter: Chapter; content: Content; move: Move | null } = $props();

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
  const film = $derived(filmOffer(view, chapter, noted('filmsSeen')));
  const sea = $derived(trip !== null && atSea(view, trip));
  const meeting = $derived(meetingOffer(view, chapter, session.settings.meetingsSeen));
  /** Die Begegnung, die gerade zu lesen ist. Ein fester Wert: Mit dem Öffnen gilt sie als gesehen, und der Hinweis verschwindet. */
  let reading = $state<typeof meeting>(null);
  function meet(): void {
    if (!meeting) return;
    reading = meeting;
    updateSettings({ meetingsSeen: [...session.settings.meetingsSeen, meetingKey(view, chapter, meeting)] }).catch((error: unknown) => console.error(error));
  }
  const openJournal = (stop: number) => (ui.journal = { chapter: view.chapter, stop });
</script>

<div class="home" class:sea={hasBoat(chapter)}>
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
              {[`Stop ${(leg?.index ?? 0) + 1} of ${legs.length}`, sea && leg ? `on the way to ${nameInText(leg.stop)}` : leg?.stop.name, upcoming !== null ? `next gift after task ${upcoming}` : null].filter(Boolean).join(' · ')}
            </p>
          {:else}
            <p class="note" data-testid="progress">
              {done === 0 ? 'No tasks done yet' : `${done} ${done === 1 ? 'task' : 'tasks'} done together`}{#if upcoming !== null}&nbsp;· next gift at {upcoming}{/if}
            </p>
            <Lanterns milestones={chapter.milestones} lit={(milestone) => done >= milestone} />
          {/if}
          <PastChapters {past} />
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
            {#if meeting}
              <button type="button" class="plain postcard-hint" data-testid="meeting-hint" data-yard={meeting.id} in:peek|global onclick={meet}>
                <svg class="lamp" viewBox="0 0 40 44" aria-hidden="true">
                  <circle class="shine" cx="20" cy="24" r="17" />
                  <path class="metal" d="M13 12h14l2 5H11zM12 34h16v4H12zM15 12a5 6 0 0 1 10 0" />
                  <rect class="glass" x="13" y="17" width="14" height="17" rx="2" />
                </svg>
                <span>{meeting.meeting.hint}</span>
              </button>
            {/if}
            {#if film}
              <button type="button" class="quiet outline film" data-testid="film-offer" data-film={film.id} onclick={() => (ui.film = film.id)}>
                <FilmIcon />
                {film.title}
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
  {#if hasBoat(chapter)}
    <Boat record={view} {chapter} />
  {:else}
    <House built={view} {chapter} players={view.players} backdrop={leg?.stop.art ?? null} stop={leg?.stop.id ?? null} />
  {/if}
</div>

{#if reading}
  <Sheet title={reading.meeting.title} onclose={() => (reading = null)}>
    <h2>{reading.meeting.title}</h2>
    <p class="tale" data-testid="meeting">{reading.meeting.text}</p>
  </Sheet>
{/if}

<style>
  .home {
    /* Platz unter dem Garten, damit die Leiste zum Platzieren nichts verdeckt. */
    padding-bottom: 20px;
    /* Wie der Boden am Ende des Gartens (House: .yard). */
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
  }

  /* Unter dem Boot geht es ins tiefe Wasser. */
  .home.sea {
    background: color-mix(in srgb, var(--petrol) 55%, var(--ink));
  }

  /* Eine Laterne: Am Steg wartet jemand. */
  .lamp {
    flex: none;
    width: 34px;
    height: 38px;
  }

  .lamp .shine {
    fill: color-mix(in srgb, var(--lantern) 35%, transparent);
  }

  .lamp .metal {
    fill: var(--wood);
    stroke: var(--cream-deep);
    stroke-width: 1.500;
  }

  .lamp .glass {
    fill: var(--lantern);
  }

  .tale {
    font-family: var(--font-title);
    font-size: 1.05rem;
    line-height: 1.55;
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

  .film {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding-left: 14px;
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
</style>
