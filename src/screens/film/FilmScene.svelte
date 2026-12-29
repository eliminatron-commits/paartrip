<script lang="ts">
  // Ein Film über der ganzen App: Titelkarte, Bild, Texte, Geste und Schluss. Was wann läuft, entscheidet der Abspieler
  // (src/film/player.svelte.ts). "Skip" steht vom ersten Augenblick an oben rechts und führt immer zurück in die App.
  import { onDestroy } from 'svelte';
  import type { Chapter, FilmScript, SvgArt } from '../../../shared/content-schema.ts';
  import { filmKey } from '../../film/due.ts';
  import { captionLook, darknessAt } from '../../film/film.ts';
  import { PICTURES } from '../../film/pictures.ts';
  import { createPlayer } from '../../film/player.svelte.ts';
  import { noteFilm } from '../../film/seen.ts';
  import { lift } from '../../lib/motion.ts';
  import { session } from '../../lib/session.svelte.ts';
  import { legEndingAt } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';

  let { film, chapter }: { film: FilmScript; chapter: Chapter } = $props();

  // Der Film steht fest, solange die Szene besteht (App.svelte erneuert sie je id).
  // svelte-ignore state_referenced_locally
  const script = film;
  // svelte-ignore state_referenced_locally
  const drawing = drawingFor(chapter);

  /** Fehlt das Bild, steht unter den Texten die Zeichnung, die zu dieser Stelle gehört: der Auftakt oder die Landschaft des Halts. */
  function drawingFor(chapter: Chapter): SvgArt | null {
    const { when } = script;
    if (when.at === 'opening') {
      const { opening } = chapter;
      return opening ? { viewBox: opening.art.viewBox, body: opening.art.body + opening.front.body } : null;
    }
    const stop = when.at === 'arrive' ? chapter.route?.stops.find((s) => s.id === when.stop) : legEndingAt(chapter, when.milestone)?.stop;
    if (!stop) return null;
    const { x, y, width, height } = stop.postcard.crop;
    return { viewBox: `${x} ${y} ${width} ${height}`, body: stop.art.body };
  }

  function note(which: 'filmsShown' | 'filmsSeen'): void {
    if (session.view) noteFilm(which, filmKey(session.view, script.id));
  }

  let canvas = $state<HTMLCanvasElement | null>(null);
  let shade = $state<HTMLElement | null>(null);
  let heading = $state<HTMLElement | null>(null);
  /** Die Texte, die gerade im Dokument stehen, nach ihrem Index im Drehbuch. */
  const texts = new Map<number, HTMLElement>();
  /** Filmzeit des letzten Bilds. */
  let shown = 0;

  function look(index: number, element: HTMLElement): void {
    const { opacity, rise } = captionLook(script.captions[index]!, shown);
    element.style.opacity = opacity.toFixed(3);
    element.style.transform = `translateY(${rise.toFixed(2)}px)`;
  }

  /** Nach jedem Bild: Deckkraft und Versatz der Texte gehen am Zustand vorbei direkt an ihre Elemente. */
  function paint(time: number): void {
    shown = time;
    if (shade) shade.style.opacity = darknessAt(time).toFixed(3);
    for (const [index, element] of texts) look(index, element);
  }

  const player = createPlayer({
    id: script.id,
    script,
    load: PICTURES[script.picture] ?? (() => Promise.reject(new Error(`Film ohne Bild: ${script.picture}`))),
    canvas: () => canvas,
    paint,
    onStart: () => note('filmsShown'),
    onClose(how) {
      note(how === 'later' ? 'filmsShown' : 'filmsSeen');
      ui.film = null;
    },
  });
  const { view } = player;
  onDestroy(() => player.close());

  $effect(() => heading?.focus());

  /**
   * Svelte setzt einen neuen Text erst nach dem Bild ins Dokument. Seine Deckkraft muss er dabei schon mitbringen, sonst blitzt er
   * ein Bild lang voll auf. In der ruhigen Fassung steht jeder Text ganz da.
   */
  const placed = (index: number) => (element: HTMLElement) => {
    if (view.stage === 'pages') {
      element.style.opacity = element.style.transform = '';
      return;
    }
    texts.set(index, element);
    look(index, element);
    return () => texts.delete(index);
  };

  const showsPicture = $derived(view.stage === 'film' || view.stage === 'paused' || (view.stage === 'pages' && view.pictures));
  /** Der Schluss: Titel und Untertitel stehen zusammen unter dem Horizont des Bilds, alles andere oben im Himmel – ohne Bild auch sie. */
  const closing = $derived(showsPicture && view.captions.some((index) => script.captions[index]!.kind !== 'say'));

  /** Nichts mehr zu überspringen: Dann steht unten "Done". */
  const atEnd = $derived((view.stage === 'film' && view.ended) || (view.stage === 'pages' && view.page === script.pages.length - 1));

  function hold(event: PointerEvent & { currentTarget: HTMLElement }): void {
    event.currentTarget.setPointerCapture(event.pointerId);
    view.holding = true;
  }
  function holdKey(event: KeyboardEvent): void {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    view.holding = event.type === 'keydown';
  }
  const release = () => (view.holding = false);
</script>

<div class="cover" role="dialog" aria-modal="true" aria-label={script.title} data-testid="film" data-film={script.id} data-stage={view.stage} out:lift|global>
  {#key view.canvasKey}
    <canvas bind:this={canvas} class:hidden={!showsPicture} aria-hidden="true"></canvas>
  {/key}
  {#if view.stage === 'pages' && !view.pictures && drawing}
    <svg class="drawing" viewBox={drawing.viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="film-drawing">{@html drawing.body}</svg>
  {/if}
  {#if view.stage === 'film' || view.stage === 'loading' || view.stage === 'paused'}
    <div class="shade" bind:this={shade} aria-hidden="true"></div>
  {/if}

  {#if view.stage === 'loading'}<p class="moment">One moment…</p>{/if}

  {#if view.stage === 'card'}
    <div class="card">
      <h2 tabindex="-1" bind:this={heading}>{script.title}</h2>
      {#if view.failedBefore}
        <p>Last time this film stopped before the end. You can read it quietly instead, or give the film another try.</p>
        <button type="button" class="main" onclick={() => void player.watch(true)}>Read it quietly</button>
        <button type="button" class="glass" onclick={() => void player.watch()}>Try the film again</button>
      {:else}
        <p>{player.calm ? 'A few still pictures. Turn them at your own pace.' : 'A short film, about a minute. Best with sound.'}</p>
        <button type="button" class="main" onclick={() => void player.watch()}>Watch</button>
      {/if}
      <button type="button" class="glass" onclick={player.close}>Later</button>
    </div>
  {:else if !atEnd}
    <button type="button" class="glass skip" onclick={player.close}>Skip</button>
  {/if}

  <!-- Nur was gerade zu lesen ist, steht im Dokument: Eine Vorlesehilfe liest jeden Text, wenn er erscheint. -->
  <div class="words" class:closing class:quiet={view.stage === 'pages'} aria-live="polite" style:--scale={view.titleScale}>
    {#if view.stage !== 'card' && view.stage !== 'loading'}
      {#each view.captions as index (index)}
        {@const caption = script.captions[index]!}
        <p class={caption.kind} lang={caption.kind === 'sub' ? 'vi' : 'en'} {@attach placed(index)} data-testid="film-text">
          {#each caption.lines as line, i (i)}<span>{line}</span>{' '}{/each}
        </p>
      {/each}
    {/if}
  </div>

  <!-- Im Schlussbild liegt rechts unten das Boot: Der Knopf rückt nach links. -->
  <div class="bar" class:aside={closing}>
    {#if view.stage === 'film' && view.gate.open}
      <!-- Wer nicht halten kann (Vorlesehilfe), löst die Geste mit einem gewöhnlichen Klick aus. -->
      <button
        type="button"
        class="glass hold"
        class:held={view.holding}
        style:--fill={view.gate.fill}
        onpointerdown={hold}
        onpointerup={release}
        onpointercancel={release}
        onlostpointercapture={release}
        onkeydown={holdKey}
        onkeyup={holdKey}
        onblur={release}
        oncontextmenu={(event) => event.preventDefault()}
        onclick={(event) => event.detail === 0 && player.passGate()}
        data-testid="film-hold"><span>{script.gate?.label}</span></button
      >
    {:else if view.stage === 'film' && view.ended}
      <button type="button" class="main" onclick={player.close}>Done</button>
    {:else if view.stage === 'paused'}
      <button type="button" class="main" onclick={player.resume}>Continue</button>
    {:else if view.stage === 'pages'}
      <button type="button" class="main" onclick={player.next}>{atEnd ? 'Done' : 'Next'}</button>
    {/if}
  </div>
</div>

<style>
  .cover {
    position: fixed;
    inset: 0;
    z-index: 50;
    overflow: hidden;
    /* Ohne Bild (Titelkarte, nur Texte) steht hier derselbe Abendhimmel wie über dem Haus. */
    background:
      var(--stars),
      linear-gradient(to bottom, var(--night), var(--dusk));
    color: var(--cream);
    /* Halten soll weder Text markieren noch das Menü von iOS öffnen. */
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    touch-action: none;
    animation: appear 0.4s ease-out;
  }

  canvas,
  .shade {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  canvas {
    display: block;
  }

  .hidden {
    visibility: hidden;
  }

  /* Unten im Bild, nach oben in den Abendhimmel auslaufend: Dort stehen die Texte. */
  .drawing {
    position: absolute;
    inset: auto 0 0;
    width: 100%;
    height: 48%;
    -webkit-mask-image: linear-gradient(to bottom, transparent, black 45%);
    mask-image: linear-gradient(to bottom, transparent, black 45%);
  }

  .shade {
    background: var(--night);
    pointer-events: none;
  }

  .card {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    overflow-y: auto;
    padding: calc(var(--safe-top) + 24px) calc(var(--safe-right) + 32px) calc(var(--safe-bottom) + 24px) calc(var(--safe-left) + 32px);
    text-align: center;
    text-wrap: balance;
    touch-action: pan-y;
  }

  .card h2 {
    color: var(--cream);
    font-size: 2.3rem;
    outline: none;
  }

  .card p {
    max-width: 20em;
    margin-bottom: 10px;
    color: var(--cream-deep);
  }

  .card button {
    width: min(100%, 300px);
  }

  .main {
    min-height: 50px;
    background: var(--lantern);
    color: var(--ink);
  }

  /* Knopf auf dem Bild: dunkles Glas, damit er auf hellem Himmel wie auf dunklem Wasser zu lesen ist. */
  .glass {
    background: color-mix(in srgb, var(--night) 62%, transparent);
    color: var(--cream);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cream) 34%, transparent);
  }

  button:focus-visible {
    outline-color: var(--lantern);
  }

  .moment {
    position: absolute;
    top: 46%;
    width: 100%;
    color: var(--cream-deep);
    text-align: center;
    animation: appear 0.5s ease-out 0.6s backwards;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  .skip {
    position: absolute;
    /* Über der Abdunklung, die zur Schrift gehört. */
    z-index: 1;
    top: calc(var(--safe-top) + 4px);
    right: calc(var(--safe-right) + 12px);
    font-size: 0.95rem;
  }

  .words {
    position: absolute;
    top: max(calc(var(--safe-top) + 52px), 84px, 11.2vh);
    left: 50%;
    width: min(100vw - var(--safe-left) - var(--safe-right) - 32px, 420px);
    translate: -50% 0;
    text-align: center;
    text-wrap: balance;
    pointer-events: none;
    text-shadow:
      0 1px 2px color-mix(in srgb, var(--night) 70%, transparent),
      0 0 26px color-mix(in srgb, var(--night) 75%, transparent);
  }

  .words span {
    display: block;
  }

  .say {
    font: 480 clamp(19px, 5.7vw, 27px) / 1.28 var(--font-title);
    letter-spacing: 0.002em;
  }

  /*
   * Vor hellem Himmel wird der obere Bildrand mit der Schrift ein wenig dunkler: über die ganze Breite und nach unten weich
   * auslaufend, damit kein Fleck zu sehen ist. Im Lauf hängt das am einzelnen Text und kommt und geht mit ihm.
   */
  .words:not(.quiet) .say::before,
  .quiet:not(.closing)::before {
    content: '';
    position: absolute;
    /* Genau so breit wie der Bildschirm: Eine größere Ebene zeichnet iOS in Kacheln nach, und das ist zu sehen. */
    inset: -240px calc(50% - 50vw) -110px;
    z-index: -1;
    background: linear-gradient(to top, transparent, color-mix(in srgb, var(--night) 20%, transparent) 60px, color-mix(in srgb, var(--night) 34%, transparent) 120px);
  }

  /* Eigene Ebene von Anfang an, sonst zeichnet der Browser die Schrift beim Auf- und Abblenden immer wieder neu. */
  .words:not(.quiet) p {
    will-change: opacity, transform;
  }

  /* Im Lauf liegen aufeinanderfolgende Texte an derselben Stelle, in der ruhigen Fassung stehen sie untereinander. */
  .words:not(.quiet, .closing) p {
    position: absolute;
    inset: 0 0 auto;
  }

  .quiet {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  /* Titel im Schlussbild: unter dem Horizont der Karte, mit ihr skaliert. */
  .closing {
    top: calc(50% + 94px * var(--scale));
    display: block;
  }

  .title {
    font: 520 calc(46px * var(--scale)) / 1.08 var(--font-title);
    letter-spacing: -0.012em;
  }

  .sub {
    margin-top: calc(10px * var(--scale));
    font: 500 max(12px, 21px * var(--scale)) / 1.3 var(--font-body);
    color: var(--lantern);
    letter-spacing: 0.05em;
  }

  .bar {
    position: absolute;
    bottom: calc(var(--safe-bottom) + 16px);
    left: 50%;
    width: min(100vw - var(--safe-left) - var(--safe-right) - 48px, 360px);
    translate: -50% 0;
  }

  .bar.aside {
    left: calc(var(--safe-left) + 24px);
    width: 132px;
    translate: none;
  }

  .bar button {
    position: relative;
    width: 100%;
    min-height: 54px;
    overflow: hidden;
    animation: appear 0.4s ease-out backwards;
  }

  .hold {
    font-size: 1.05rem;
    touch-action: none;
  }

  /* Füllt sich, solange gehalten wird. */
  .hold::before {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, var(--lantern) 42%, transparent);
    transform: scaleX(var(--fill));
    transform-origin: 0 50%;
  }

  .hold span {
    position: relative;
    pointer-events: none;
  }

  .hold.held {
    box-shadow: inset 0 0 0 2px var(--lantern);
  }
</style>
