<script lang="ts">
  // Das Haus eines abgeschlossenen Kapitels, nur zum Anschauen: alle Laternen leuchten, die Erinnerungsstücke
  // hängen noch unter dem Dach. Ersetzt Home, solange es offen ist – nie liegen zwei Häuser zugleich im DOM.
  // Eine abgeschlossene Reise zeigt ihre Karte ganz gefahren, den Bus vor der Landschaft des letzten Halts und
  // führt ins Tagebuch.
  import { isTrip } from '../../../shared/content-schema.ts';
  import type { HouseView } from '../../../shared/model.ts';
  import { dayKey } from '../../../shared/time.ts';
  import type { PastEntry } from '../../lib/house.ts';
  import { currentLeg, type TripRecord } from '../../lib/trip.ts';
  import { hasBoat } from '../../lib/boat.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import Boat from './Boat.svelte';
  import House from './House.svelte';
  import Lanterns from './Lanterns.svelte';
  import TripMap from './TripMap.svelte';

  let { view, entry }: { view: HouseView; entry: PastEntry } = $props();
  const { record, chapter } = $derived(entry);

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /** "2026-11-11" (Kalendertag in Berlin) → "11 Nov 2026". */
  function day(time: string): string {
    const [year, month, date] = dayKey(time).split('-').map(Number);
    return `${date} ${MONTHS[(month ?? 1) - 1]} ${year}`;
  }

  const count = $derived(record.done.length);
  const span = $derived(`${day(record.startedAt)} – ${day(record.endedAt)}`);

  const trip = $derived(isTrip(chapter) ? chapter : null);
  // Ganz gefahren: Alle Halte sind besucht; hinter dem Bus liegt die Landschaft des letzten (currentLeg).
  const traveled = $derived<TripRecord>({ ...record, ended: true });
  const last = $derived(trip ? currentLeg(traveled, trip) : null);
  const openJournal = (stop: number) => (ui.journal = { chapter: record.number, stop });
</script>

<div class="home" class:sea={hasBoat(chapter)}>
  <div class="sky">
    <div class="page">
      <button type="button" class="back" onclick={() => (ui.pastChapter = null)}>Back</button>
      <section class="intro" aria-labelledby="past-title">
        <h2 id="past-title">
          <span class="eyebrow">Chapter {chapter.number}</span> · {chapter.title} · <span class="vi" lang="vi">{chapter.titleVi}</span>
        </h2>
        <p class="note" data-testid="past-progress">{count} {count === 1 ? 'task' : 'tasks'} together · {span}</p>
        {#if trip}
          <div class="row">
            <button type="button" class="outline" data-testid="journal-button" onclick={() => last && openJournal(last.index)} disabled={!last}>Our travel journal</button>
          </div>
        {:else}
          <Lanterns milestones={chapter.milestones} lit={() => true} />
        {/if}
      </section>
    </div>
    {#if trip}
      <div class="chart-wrap">
        <TripMap chapter={trip} record={traveled} onstop={openJournal} />
      </div>
    {/if}
  </div>
  {#if hasBoat(chapter)}
    <Boat record={{ ...record, buildTurns: [], ended: true }} {chapter} readonly />
  {:else}
    <House built={{ ...record, buildTurns: [] }} {chapter} players={view.players} readonly backdrop={last?.stop.art ?? null} stop={last?.stop.id ?? null} />
  {/if}
</div>

<style>
  .home {
    padding-bottom: 20px;
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
  }

  .home.sea {
    background: color-mix(in srgb, var(--petrol) 55%, var(--ink));
  }

  .sky {
    background:
      var(--stars),
      linear-gradient(to bottom, var(--petrol), var(--dusk));
  }

  .sky .page {
    padding-top: 8px;
    padding-bottom: 8px;
    gap: 12px;
  }

  /* Ein ruhiger Umriss auf dem Abendhimmel. */
  .back {
    align-self: flex-start;
    background: transparent;
    color: var(--cream);
    box-shadow: inset 0 0 0 2px var(--cream-deep);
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

  .intro .eyebrow,
  .intro .note {
    color: var(--cream-deep);
  }

  .intro .vi {
    color: var(--lantern);
  }

  .outline {
    margin-top: 8px;
    background: transparent;
    color: var(--cream);
    box-shadow: inset 0 0 0 2px var(--cream-deep);
  }

  /* Die Karte liegt als Blatt auf dem Abendhimmel. */
  .chart-wrap {
    padding: 8px calc(var(--safe-right) + 20px) 26px calc(var(--safe-left) + 20px);
  }
</style>
