<script lang="ts">
  // Das Haus eines abgeschlossenen Kapitels, nur zum Anschauen: alle Laternen leuchten, die Erinnerungsstücke
  // hängen noch unter dem Dach. Ersetzt Home, solange es offen ist – nie liegen zwei Häuser zugleich im DOM.
  import type { HouseView } from '../../../shared/model.ts';
  import { dayKey } from '../../../shared/time.ts';
  import type { PastEntry } from '../../lib/house.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import House from './House.svelte';
  import Lanterns from './Lanterns.svelte';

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
</script>

<div class="home">
  <div class="sky">
    <div class="page">
      <button type="button" class="back" onclick={() => (ui.pastChapter = null)}>Back</button>
      <section class="intro" aria-labelledby="past-title">
        <h2 id="past-title">
          <span class="eyebrow">Chapter {chapter.number}</span> · {chapter.title} · <span class="vi" lang="vi">{chapter.titleVi}</span>
        </h2>
        <p class="note" data-testid="past-progress">{count} {count === 1 ? 'task' : 'tasks'} together · {span}</p>
        <Lanterns milestones={chapter.milestones} lit={() => true} />
      </section>
    </div>
  </div>
  <House built={{ ...record, buildTurns: [] }} {chapter} players={view.players} readonly />
</div>

<style>
  .home {
    padding-bottom: 20px;
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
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
</style>
