<script lang="ts">
  // Der Auftakt eines Kapitels (chapter.opening): oben ein paar Sätze im Abendhimmel, unten die Szene. "Let's go" merkt
  // sich auf diesem Gerät "gesehen" und führt nach Home; was auf der vorderen Zeichnung steht (Bus oder Boot), fährt dabei davon.
  // Liegt über der ganzen App wie die Szene eines Meilensteins.
  import type { Chapter, Opening } from '../../../shared/content-schema.ts';
  import type { HouseView } from '../../../shared/model.ts';
  import { arrive, curtain, depart, departing } from '../../lib/motion.ts';
  import { openingKey } from '../../lib/opening.ts';
  import { placeNoun } from '../../lib/trip.ts';
  import { session, updateSettings } from '../../lib/session.svelte.ts';
  import { go, ui } from '../../lib/ui.svelte.ts';

  let { view, chapter, opening }: { view: HouseView; chapter: Chapter; opening: Opening } = $props();

  let heading = $state<HTMLElement | null>(null);
  $effect(() => heading?.focus());

  function leave(): void {
    const key = openingKey(view);
    if (ui.openingsLeft.includes(key)) return;
    go('home');
    // Los geht es auch, wenn sich der Merker nicht sichern lässt: Sonst säße der Spieler hinter der Szene fest. Schlimmstenfalls
    // sieht er sie nach einem Neustart noch einmal.
    ui.departing = true;
    setTimeout(() => (ui.departing = false), departing());
    ui.openingsLeft.push(key);
    updateSettings({ openingsSeen: [...session.settings.openingsSeen, key] }).catch((error: unknown) => console.error(error));
  }
</script>

<!-- Die Hülle trägt selbst keinen Übergang: Svelte macht inaktiv, was ausblendet – dann gingen Tipper während der Abfahrt
     unsichtbar an die App dahinter. -->
<div class="cover" role="dialog" aria-modal="true" aria-labelledby="opening-title" data-testid="opening">
  <div class="scene" in:arrive|global out:curtain|global>
    <div class="words">
      <p class="eyebrow">Chapter {chapter.number}</p>
      <h2 id="opening-title" tabindex="-1" bind:this={heading}>{chapter.title} <span class="vi" lang="vi">{chapter.titleVi}</span></h2>
      <p>{opening.text}</p>
    </div>
    <!-- Beide Zeichnungen liegen genau übereinander; oben sind sie durchsichtig, dort scheint der Abendhimmel durch. -->
    <div class="picture" aria-hidden="true">
      <svg viewBox={opening.art.viewBox} preserveAspectRatio="xMidYMax slice">{@html opening.art.body}</svg>
      <div class="front" out:depart|global={placeNoun(chapter)}>
        <svg viewBox={opening.front.viewBox} preserveAspectRatio="xMidYMax slice">{@html opening.front.body}</svg>
      </div>
    </div>
    <div class="bar"><button type="button" onclick={leave}>{opening.button ?? "Let's go"}</button></div>
  </div>
</div>

<style>
  .cover {
    position: fixed;
    inset: 0;
    z-index: 30;
  }

  .scene {
    /* Sterne nur dort, wo kein Text steht: über und unter den Sätzen. */
    --stars:
      radial-gradient(1.6px 1.6px at 12% 3%, var(--cream) 50%, transparent 52%), radial-gradient(1.2px 1.2px at 57% 5.5%, var(--cream-deep) 50%, transparent 52%),
      radial-gradient(1.6px 1.6px at 88% 2.5%, var(--cream) 50%, transparent 52%), radial-gradient(1.4px 1.4px at 93% 9%, var(--cream-deep) 50%, transparent 52%);
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden auto;
    overscroll-behavior: contain;
    background:
      var(--stars),
      linear-gradient(to bottom, var(--petrol), var(--dusk) 48%);
    color: var(--cream);
  }

  .words {
    /* Über dem Himmel der Zeichnung: Auf kurzen Bildschirmen rückt sie ein Stück unter den Text. */
    position: relative;
    z-index: 1;
    flex: none;
    margin-bottom: -16px;
    padding: calc(var(--safe-top) + 12px) calc(var(--safe-right) + 24px) 0 calc(var(--safe-left) + 24px);
  }

  .eyebrow {
    color: var(--cream-deep);
  }

  h2 {
    margin: 2px 0 10px;
    color: var(--cream);
    font-size: 1.9rem;
    outline: none;
  }

  .vi {
    color: var(--lantern);
    font-size: 1.3rem;
    white-space: nowrap;
  }

  .picture {
    position: relative;
    flex: none;
    width: 100%;
    max-height: 68dvh;
    aspect-ratio: 400 / 540;
    margin-top: auto;
    /* Der Bus verlässt das Bild am Rand, ohne dass die Seite breiter wird. */
    overflow: hidden;
  }

  .picture svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .front {
    position: absolute;
    inset: 0;
    will-change: transform;
  }

  /* Der Knopf liegt auf der Straße, immer am unteren Rand – auch wenn die Szene rollt. */
  .bar {
    --below: 16px;
    position: sticky;
    bottom: 0;
    z-index: 1;
    flex: none;
    margin-top: calc(-50px - var(--below) - var(--safe-bottom));
    padding: 0 calc(var(--safe-right) + 24px) calc(var(--safe-bottom) + var(--below)) calc(var(--safe-left) + 24px);
  }

  .bar button {
    width: 100%;
    min-height: 50px;
    background: var(--lantern);
    color: var(--ink);
  }

  /* Auf kürzeren iPhones rückt der Text zusammen, damit die ganze Szene ohne Rollen passt. */
  @media (orientation: portrait) and (max-height: 860px) {
    .words {
      padding-top: calc(var(--safe-top) + 4px);
      font-size: 16px;
    }

    h2 {
      margin-bottom: 6px;
    }

    .bar {
      --below: 6px;
    }
  }

  /* Sehr kurze iPhones (ohne Dynamic Island): Das Bild wird kleiner statt beschnitten und läuft seitlich weich aus. */
  @media (orientation: portrait) and (max-height: 740px) {
    .picture {
      width: auto;
      height: 60dvh;
      margin-inline: auto;
      mask-image: linear-gradient(to right, transparent, var(--ink) 4%, var(--ink) 96%, transparent);
    }
  }

  /* Im Querformat stehen Text und Knopf neben dem Bild, das zum Text hin weich ausläuft. */
  @media (orientation: landscape) {
    .scene {
      /* Links steht bis oben hin Text: Sterne nur über dem Bild. */
      --stars:
        radial-gradient(1.6px 1.6px at 61% 9%, var(--cream) 50%, transparent 52%), radial-gradient(1.2px 1.2px at 74% 5%, var(--cream-deep) 50%, transparent 52%),
        radial-gradient(1.6px 1.6px at 92% 12%, var(--cream) 50%, transparent 52%);
      display: grid;
      grid-template: 1fr auto / 1fr 1fr;
    }

    .words {
      margin-bottom: 12px;
      padding-right: 20px;
    }

    .picture {
      grid-area: 1 / 2 / 3 / 3;
      position: sticky;
      top: 0;
      height: 100dvh;
      max-height: none;
      aspect-ratio: auto;
      mask-image: linear-gradient(to right, transparent, var(--ink) 5%);
    }

    .bar {
      margin-top: 0;
      padding-right: 20px;
    }
  }

  @media (orientation: landscape) and (max-height: 420px) {
    .words {
      margin-bottom: 6px;
      padding-top: calc(var(--safe-top) + 6px);
      font-size: 15px;
    }

    h2 {
      margin-bottom: 6px;
      font-size: 1.6rem;
    }

    .bar {
      --below: 8px;
    }
  }
</style>
