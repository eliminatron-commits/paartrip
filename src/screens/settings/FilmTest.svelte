<script lang="ts">
  // Vorübergehend: Läuft ein live gerechneter Film auf diesem iPhone flüssig? Der Abschnitt verschwindet nach dem Versuch wieder.
  import { playFilm } from '../../film/player.svelte.ts';
  import { session } from '../../lib/session.svelte.ts';

  const report = $derived(session.settings.filmReport);
  const times = (count: number) => (count === 1 ? 'once' : `${count} times`);
</script>

<section class="panel" aria-labelledby="film-title">
  <h2 id="film-title">Film test</h2>
  <p class="note">Does a short film run smoothly on this iPhone? This is only a test and will disappear again.</p>
  <div class="row"><button type="button" class="quiet" onclick={() => playFilm('casting-off')}>Play the test film</button></div>
  {#if report}
    <div class="report" data-testid="film-report">
      <p>
        <strong>Last run{report.finished ? '' : ' (stopped early)'}: {report.fps} pictures per second.</strong>
        Late: {report.late} %, sharpness {report.sharpness}, app left {times(report.breaks)}{report.lost ? `, picture lost ${times(report.lost)}` : ''}.
      </p>
      <p>{report.shots.map(([shot, fps]) => `${shot} ${fps}`).join(' · ')}</p>
      <p>gap {report.gap} ms · work {report.work} ms · changes {report.changes}</p>
    </div>
  {/if}
</section>

<style>
  .report {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
</style>
