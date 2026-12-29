<script lang="ts">
  // Home, solange die App das laufende Kapitel noch nicht kennt: der Hinweis auf das Update und die Türen zu allem, was
  // davor war. Haus, Bus und Reisetagebuch früherer Kapitel bleiben immer erreichbar (feste Bedingung des Nutzers).
  import type { Content } from '../../../shared/content-schema.ts';
  import { type HouseView, otherSlot } from '../../../shared/model.ts';
  import FurtherAlong from '../../components/FurtherAlong.svelte';
  import { pastChapters } from '../../lib/house.ts';
  import PastChapters from './PastChapters.svelte';

  let { view, content }: { view: HouseView; content: Content } = $props();

  const names = $derived([view.players[view.you]?.name, view.players[otherSlot(view.you)]?.name].filter(Boolean).join(' & '));
</script>

<header class="dusk">
  <h2 data-testid="house-names">{names}</h2>
  <PastChapters past={pastChapters(view, content)} />
</header>
<div class="page">
  <section class="panel">
    <FurtherAlong />
  </section>
</div>
