<script lang="ts">
  // Der Bereich, in dem sich Bus und Boot seitlich wischen lassen; die Seite selbst rollt weiter nur senkrecht. Wo es weitergeht,
  // zeigen ein weicher Rand und ein Knopf. `children` liegt in einer Welt, die `--cols` Spalten breit ist (eine Spalte: --col).
  import type { Snippet } from 'svelte';

  interface Props {
    noun: 'bus' | 'boat';
    /** Der Halt, vor dessen Landschaft das Fahrzeug steht. */
    stop: string | null;
    /** `--cols` (Breite in Spalten) und was `children` sonst noch braucht. */
    style: string;
    root?: HTMLElement | null;
    /** Was über der Welt steht und beim Wischen bleibt, wo es ist. */
    overlay?: Snippet;
    children: Snippet;
  }
  let { noun, stop, style, root = $bindable(null), overlay, children }: Props = $props();

  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pan = $state<HTMLElement | null>(null);
  let more = $state({ left: false, right: false });
  function measure(): void {
    if (!pan) return;
    more = { left: pan.scrollLeft > 4, right: pan.scrollLeft + pan.clientWidth < pan.scrollWidth - 4 };
  }
  $effect(() => {
    if (!pan) return;
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(pan);
    if (pan.firstElementChild) watcher.observe(pan.firstElementChild);
    return () => watcher.disconnect();
  });
  /** Rollt um etwa eine Bildschirmbreite; bei "Bewegung reduzieren" sofort. */
  function push(direction: -1 | 1): void {
    pan?.scrollBy({ left: direction * pan.clientWidth * 0.85, behavior: calm() ? 'auto' : 'smooth' });
  }
</script>

<div class="trip" class:sea={noun === 'boat'} bind:this={root} data-testid={noun} data-stop={stop}>
  {@render overlay?.()}
  {#if more.left || more.right}
    <!-- Die Knöpfe bleiben beim Rollen der Seite auf halber Höhe des Bildschirms. -->
    <div class="nav">
      {#if more.left}<button type="button" class="plain nudge left" aria-label="Scroll the {noun} left" onclick={() => push(-1)}>‹</button>{/if}
      {#if more.right}<button type="button" class="plain nudge right" aria-label="Scroll the {noun} right" onclick={() => push(1)}>›</button>{/if}
    </div>
    {#if more.left}<div class="fade left" aria-hidden="true"></div>{/if}
    {#if more.right}<div class="fade right" aria-hidden="true"></div>{/if}
  {/if}
  <div class="pan" bind:this={pan} onscroll={measure} data-testid="{noun}-pan">
    <div class="world" {style}>{@render children()}</div>
    <!-- Im Querformat rollt das Bild bis unter Uhr bzw. Dynamic Island (Safe Area links und rechts). Was dort liegt, ist nur
         zu sehen, nicht anzutippen: Die Wächter fangen den Tipp ab. Im Hochformat sind sie 0 breit. Sie liegen im
         Wischbereich, damit es sich auch von dort wischen lässt. -->
    <div class="guards" aria-hidden="true">
      <div class="guard left"></div>
      <div class="guard right"></div>
    </div>
  </div>
</div>

<style>
  .trip {
    position: relative;
    background: color-mix(in srgb, var(--sage-deep) 30%, var(--ink));
  }

  /* Jenseits der Landschaft ist auf der Seereise Wasser. */
  .sea {
    background: color-mix(in srgb, var(--petrol) 55%, var(--ink));
  }

  .pan {
    display: grid;
    container-type: inline-size;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }

  .pan::-webkit-scrollbar {
    display: none;
  }

  .world {
    --col: min(100cqw - var(--safe-left) - var(--safe-right), 520px);
    grid-area: 1 / 1;
    position: relative;
    box-sizing: content-box;
    width: max(100cqw - var(--safe-left) - var(--safe-right), calc(var(--col) * var(--cols)));
    padding-inline: var(--safe-left) var(--safe-right);
    /* clip statt hidden: Mit hidden wäre .world selbst ein Scroll-Container, und scrollIntoView beim Platzieren
       rollte ihn ein Stück – danach bliebe der linke Teil des Busses abgeschnitten. Rollen soll nur .pan. */
    overflow: clip;
  }

  /* Wo es weitergeht: ein weicher Rand und ein runder Knopf auf halber Höhe des Bildschirms. */
  .nav {
    position: sticky;
    top: 40%;
    z-index: 4;
    height: 0;
  }

  .nudge {
    position: absolute;
    top: calc(var(--tap) / -2);
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--cream) 90%, transparent);
    box-shadow:
      0 0 0 2px var(--petrol),
      var(--lift);
    color: var(--petrol);
    font-size: 1.9rem;
    line-height: 1;
  }

  .nudge.left {
    left: calc(var(--safe-left) + 8px);
  }

  .nudge.right {
    right: calc(var(--safe-right) + 8px);
  }

  /* Liegt über dem Bus, bleibt beim Wischen stehen und lässt alles außer den beiden Wächtern durch. */
  .guards {
    grid-area: 1 / 1;
    justify-self: start;
    position: sticky;
    left: 0;
    z-index: 2;
    width: 100cqw;
    pointer-events: none;
  }

  .guard {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: auto;
  }

  .guard.left {
    left: 0;
    width: var(--safe-left);
  }

  .guard.right {
    right: 0;
    width: var(--safe-right);
  }

  .fade {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 3;
    width: 56px;
    pointer-events: none;
    /* Oben läuft der Rand in den Himmel aus, sonst stünde dort eine waagerechte Kante. */
    mask-image: linear-gradient(to bottom, transparent, var(--ink) 96px);
  }

  /* Der Rand beginnt am Bildschirmrand, nicht erst hinter der Safe Area – sonst stünde dort eine harte Kante. */
  .fade.left {
    left: 0;
    width: calc(var(--safe-left) + 56px);
    background: linear-gradient(to right, color-mix(in srgb, var(--ink) 50%, transparent), transparent);
  }

  .fade.right {
    right: 0;
    width: calc(var(--safe-right) + 56px);
    background: linear-gradient(to left, color-mix(in srgb, var(--ink) 50%, transparent), transparent);
  }
</style>
