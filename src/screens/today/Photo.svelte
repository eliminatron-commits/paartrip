<script lang="ts">
  // Ein Foto aus einer Notiz- oder Foto-Aufgabe. Es kommt aus dem Fotospeicher des Geräts (photos.svelte.ts);
  // bis es dort liegt, hält ein Platzhalter im Seitenverhältnis des Fotos den Platz, damit nichts springt.
  import type { PhotoRef } from '../../../shared/model.ts';
  import { photos } from '../../lib/photos.svelte.ts';

  let { photo, alt }: { photo: PhotoRef; alt: string } = $props();

  const src = $derived(photos.url(photo.id));
</script>

<figure class="photo" style:aspect-ratio="{photo.width} / {photo.height}" data-testid="photo" data-photo={photo.id}>
  {#if src}
    <img {src} {alt} width={photo.width} height={photo.height} />
  {:else}
    <figcaption class="waiting">The photo shows up once it has loaded.</figcaption>
  {/if}
</figure>

<style>
  .photo {
    display: grid;
    place-items: center;
    width: 100%;
    max-height: 70vh;
    margin: 0;
    overflow: hidden;
    border-radius: 12px;
    background: var(--cream-deep);
    box-shadow: var(--lift);
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .waiting {
    padding: 12px;
    color: var(--ink-soft);
    font-size: 0.9rem;
    text-align: center;
  }
</style>
