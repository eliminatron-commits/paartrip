<script lang="ts">
  // Das Haus ist in einem Kapitel, das dieses Bündel noch nicht kennt: So ist es direkt nach dem Hochladen eines neuen
  // Kapitels, bis jemand auf "Update" tippt. Der Hinweis steht dort, wo sonst das laufende Kapitel wäre.
  import { ui } from '../lib/ui.svelte.ts';
</script>

<p data-testid="further-along">This house is further along than this version of the app. Please update it in the settings.</p>
<div class="row">
  <button type="button" class="quiet" onclick={() => (ui.settings = true)}>Open settings</button>
</div>
