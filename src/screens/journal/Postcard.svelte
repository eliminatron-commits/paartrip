<script lang="ts">
  // Die Postkarte eines Halts: vorn ein Ausschnitt der Landschaft des Halts, hinten "Greetings from …" mit
  // Briefmarke und Poststempel. Marke und Stempel zeichnet die App selbst; die Landschaft steht nur hier im DOM
  // (sonst gäbe es doppelte ids). Der Text kommt aus den Inhalten, geschrieben an beide.
  import type { Stop } from '../../../shared/content-schema.ts';
  import type { IsoTime } from '../../../shared/model.ts';
  import { nameInText } from '../../lib/trip.ts';
  import { dayParts } from './dates.ts';

  /** `vehicle`: womit das Paar unterwegs ist – es steht auf der Briefmarke. */
  let { stop, to, arrivedAt, vehicle }: { stop: Stop; to: string; arrivedAt: IsoTime | null; vehicle: 'bus' | 'boat' } = $props();

  const crop = $derived(stop.postcard.crop);
  const stamped = $derived(arrivedAt ? dayParts(arrivedAt) : null);
</script>

<div class="postcard" data-testid="postcard" data-stop={stop.id}>
  <div class="front">
    <div class="picture">
      <svg viewBox="{crop.x} {crop.y} {crop.width} {crop.height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Postcard picture: {stop.name}">
        {@html stop.art.body}
      </svg>
    </div>
  </div>

  <div class="back">
    <div class="head">
      <div class="title">
        <h3>Greetings from <span class="place">{nameInText(stop)}</span></h3>
        {#if stop.nameVi}<p class="vi" lang="vi">{stop.nameVi}</p>{/if}
        <p class="region">{stop.region}</p>
      </div>
      <div class="stamps" aria-hidden="true">
        <svg class="stamp" viewBox="0 0 56 68">
          <rect class="shade" x="6" y="7" width="48" height="60" />
          <rect class="paper" x="4" y="4" width="48" height="60" />
          <rect class="edge" x="4" y="4" width="48" height="60" />
          <rect class="frame" x="10" y="10" width="36" height="48" />
          <circle class="sun" cx="37" cy="23" r="5" />
          {#if vehicle === 'boat'}
            <path class="sail" d="M25 17Q15 30 15 41L25 42zM28 18Q36 30 41 41L28 42z" />
            <path class="patch" d="M18.500 33l4-.5.300 4-4 .5z" />
            <path class="mast" d="M26.500 14V46" />
            <path class="bus" d="M13 45Q27 47 43 44Q41 53 35 54H20Q15 53 13 45z" />
            <path class="sea" d="M10 58V52q4.500-3 9 0t9 0 9 0 9 0v6z" />
          {:else}
            <path class="hill" d="M10 58V47q9-8 17-3t19-3v17z" />
            <rect class="bus" x="16" y="36" width="24" height="12" rx="3.500" />
            <rect class="window" x="19" y="39" width="5" height="4" rx="1" />
            <rect class="window" x="26" y="39" width="5" height="4" rx="1" />
            <rect class="window" x="33" y="39" width="4" height="4" rx="1" />
            <circle class="wheel" cx="22" cy="49" r="2.500" />
            <circle class="wheel" cx="34" cy="49" r="2.500" />
          {/if}
        </svg>
        <svg class="postmark" viewBox="0 0 96 48">
          <circle class="ring" cx="24" cy="24" r="19" />
          <circle class="ring thin" cx="24" cy="24" r="15" />
          <path class="waves" d="M46 14q5-4 10 0t10 0 10 0 10 0M46 24q5-4 10 0t10 0 10 0 10 0M46 34q5-4 10 0t10 0 10 0 10 0" />
          {#if stamped}
            <text class="day" x="24" y="24" text-anchor="middle">{stamped.day}</text>
            <text class="month" x="24" y="33" text-anchor="middle">{stamped.month}</text>
          {/if}
        </svg>
      </div>
    </div>

    <p class="message">{stop.postcard.text}</p>

    <div class="address">
      <span class="to">To</span>
      <span class="who">{to}</span>
    </div>
  </div>
</div>

<style>
  .postcard {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* Vorderseite: weißer Rand, leicht schief, mit einem Glanz über dem Bild. */
  .front {
    padding: 9px;
    border-radius: 5px;
    background: var(--cream);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--wood) 22%, transparent),
      0 14px 22px -14px color-mix(in srgb, var(--ink) 75%, transparent),
      0 2px 3px color-mix(in srgb, var(--ink) 25%, transparent);
    transform: rotate(-1.2deg);
  }

  .picture {
    position: relative;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    border-radius: 2px;
    background: var(--petrol);
  }

  .picture svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Glanz von oben links und dunkle Ecken: wie bedrucktes Papier. */
  .picture::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      linear-gradient(125deg, color-mix(in srgb, var(--cream) 26%, transparent), transparent 38%),
      radial-gradient(120% 120% at 50% 40%, transparent 62%, color-mix(in srgb, var(--ink) 30%, transparent));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 25%, transparent);
  }

  /* Rückseite. */
  .back {
    --paper: color-mix(in srgb, var(--cream-deep) 60%, var(--cream));
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 16px 14px;
    border-radius: 5px;
    background: var(--paper);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--wood) 20%, transparent),
      0 12px 20px -14px color-mix(in srgb, var(--ink) 70%, transparent);
    transform: rotate(0.8deg);
  }

  .head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  .title {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding-top: 4px;
  }

  h3 {
    font-size: 1.35rem;
    overflow-wrap: anywhere;
  }

  /* "Đà Nẵng" bleibt beisammen, umbrochen wird davor. */
  .place {
    white-space: nowrap;
  }

  .region {
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  .vi {
    font-size: 1rem;
  }

  .stamps {
    position: relative;
    flex: none;
    width: 84px;
    height: 80px;
  }

  .stamp {
    display: block;
    width: 56px;
    height: 68px;
    margin-left: auto;
    transform: rotate(2deg);
  }

  .stamp .shade {
    fill: color-mix(in srgb, var(--ink) 28%, transparent);
  }

  .stamp .paper {
    fill: var(--cream);
  }

  /* Gezackter Rand: Punkte in Papierfarbe auf der Kante, die Zähne beschneiden die Marke. */
  .stamp .edge {
    fill: none;
    stroke: var(--paper);
    stroke-width: 3;
    stroke-dasharray: 0 6;
    stroke-linecap: round;
  }

  .stamp .frame {
    fill: var(--petrol);
  }

  .stamp .sun {
    fill: var(--lantern);
  }

  .stamp .hill {
    fill: var(--sage-deep);
  }

  .stamp .bus {
    fill: var(--terracotta-soft);
  }

  .stamp .window {
    fill: var(--cream);
  }

  .stamp .wheel {
    fill: var(--ink);
  }

  .stamp .sail {
    fill: var(--cream);
  }

  .stamp .patch {
    fill: var(--petrol);
  }

  .stamp .mast {
    stroke: var(--wood);
    stroke-width: 1.500;
  }

  .stamp .sea {
    fill: var(--sage-deep);
  }

  /* Der Stempel liegt halb über der Marke. */
  .postmark {
    position: absolute;
    left: -9px;
    top: 32px;
    width: 96px;
    height: 48px;
    transform: rotate(-9deg);
    opacity: 0.78;
  }

  .postmark .ring,
  .postmark .waves {
    fill: none;
    stroke: var(--ink-soft);
    stroke-width: 1.600;
    stroke-linecap: round;
  }

  .postmark .thin {
    stroke-width: 0.8;
  }

  .postmark text {
    fill: var(--ink-soft);
    font-family: var(--font-title);
    font-weight: 700;
  }

  .postmark .day {
    font-size: 11px;
  }

  .postmark .month {
    font-size: 7.500px;
    letter-spacing: 0.1em;
  }

  .message {
    font-family: var(--font-title);
    font-size: 1.05rem;
    line-height: 1.5;
    color: var(--ink);
  }

  /* Anschriftfeld: zwei Linien wie auf einer echten Karte. */
  .address {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, var(--ink-soft) 45%, transparent);
  }

  .to {
    color: var(--ink-soft);
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .who {
    flex: 1;
    min-width: 0;
    padding-bottom: 2px;
    border-bottom: 1px solid color-mix(in srgb, var(--ink-soft) 45%, transparent);
    font-family: var(--font-title);
    font-size: 1.1rem;
    color: var(--petrol);
    overflow-wrap: anywhere;
  }
</style>
