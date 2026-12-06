<script lang="ts">
  // Die Meilensteine als Laternen an einer Schnur: erreicht = sie leuchtet. Auf Home und im Haus eines
  // abgeschlossenen Kapitels dieselbe Zeichnung.
  let { milestones, lit }: { milestones: number[]; lit: (milestone: number) => boolean } = $props();

  /** Breite der Laternen-Zeichnung; die Schnur hängt in der Mitte am tiefsten. */
  const STRING = 360;
  const sag = (x: number) => 4 + 28 * (x / STRING) * (1 - x / STRING);
  const lanterns = $derived(
    milestones.map((milestone, index, all) => {
      const x = (STRING * (index + 0.5)) / all.length;
      return { milestone, x, y: sag(x), lit: lit(milestone) };
    }),
  );
</script>

<svg class="lanterns" viewBox="0 0 {STRING} 50" aria-hidden="true">
  <defs>
    <radialGradient id="ui-lantern-glow">
      <stop offset="0" stop-color="var(--lantern)" stop-opacity="0.6" />
      <stop offset="1" stop-color="var(--lantern)" stop-opacity="0" />
    </radialGradient>
  </defs>
  <path class="string" d="M0 4Q{STRING / 2} 32 {STRING} 4" />
  {#each lanterns as { milestone, x, y, lit } (milestone)}
    <g class="lantern" class:lit transform="translate({x} {y})">
      {#if lit}<circle class="glow" cy="19" r="26" />{/if}
      <path class="hanger" d="M0 0v5" />
      <rect class="cap" x="-5" y="4.500" width="10" height="3" rx="1" />
      <ellipse class="body" cy="19" rx="12" ry="12.500" />
      <path class="rib" d="M-6 8.500q-5 10.500 0 21M6 8.500q5 10.500 0 21" />
      <rect class="cap" x="-4" y="30.500" width="8" height="2.500" rx="1" />
      <text y="23.300" text-anchor="middle">{milestone}</text>
    </g>
  {/each}
</svg>

<style>
  .lanterns {
    display: block;
    width: 100%;
    margin-top: 6px;
    overflow: visible;
  }

  .string,
  .hanger {
    fill: none;
    stroke: var(--cream-deep);
    stroke-width: 1;
    opacity: 0.7;
  }

  .cap {
    fill: var(--cream-deep);
    opacity: 0.75;
  }

  .body {
    fill: color-mix(in srgb, var(--cream) 10%, transparent);
    stroke: var(--cream-deep);
    stroke-width: 1.2;
  }

  .rib {
    fill: none;
    stroke: var(--cream-deep);
    stroke-width: 0.7;
    opacity: 0.4;
  }

  .lantern text {
    fill: var(--cream-deep);
    font-size: 11.5px;
    font-weight: 800;
  }

  .glow {
    fill: url(#ui-lantern-glow);
  }

  .lit .body {
    fill: var(--lantern);
    stroke: var(--cream);
  }

  .lit .cap {
    fill: var(--terracotta-soft);
    opacity: 1;
  }

  .lit .rib {
    stroke: var(--terracotta);
    opacity: 0.35;
  }

  .lit text {
    fill: var(--ink);
  }
</style>
