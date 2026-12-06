<script lang="ts">
  // Hat der Partner seine App verloren (und keine Sicherung), stellt dieses Gerät einen Code für seinen Platz aus.
  // Er gibt ihn auf dem neuen bzw. leeren Telefon unter "I have a code" ein und ist wieder im Haus, mit allem.
  // Teil von "This phone" in den Einstellungen.
  import { formatCode, RELINK_HOURS } from '../../shared/limits.ts';
  import { ApiFailure } from '../lib/api.ts';
  import { makeRelinkCode } from '../lib/session.svelte.ts';

  let { partner }: { partner: string } = $props();

  let code = $state<string | null>(null);
  let until = $state('');
  let busy = $state(false);
  let copied = $state(false);
  let problem = $state('');

  async function make(): Promise<void> {
    busy = true;
    problem = '';
    copied = false;
    try {
      const made = await makeRelinkCode();
      code = made.code;
      until = new Date(made.expiresAt).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
    } catch (error) {
      if (!(error instanceof ApiFailure)) console.error(error);
      problem = error instanceof ApiFailure && error.code === 'offline' ? "No connection. Try again when you're online." : 'Something went wrong. Please try again.';
    } finally {
      busy = false;
    }
  }

  async function copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(formatCode(value));
      copied = true;
    } catch {
      // Ohne Zwischenablage bleibt der Code zum Abtippen sichtbar.
    }
  }
</script>

<h3>If {partner} loses the app</h3>
<p>
  Without a backup file, {partner} can still come back. Make a code here. On {partner}'s phone: add the app again, choose "I have a code" and type
  it in. Everything in the house stays as it is.
</p>
{#if code}
  <p class="code" data-testid="relink-code">{formatCode(code)}</p>
  <p class="note">Works once, until {until}. Once {partner} uses it, the app on {partner}'s old phone stops working. A new code replaces this one.</p>
  <div class="row">
    <button type="button" class="quiet" onclick={() => code && copy(code)}>{copied ? 'Copied' : 'Copy code'}</button>
    <button type="button" class="quiet" disabled={busy} onclick={make}>Make a new code</button>
  </div>
{:else}
  <p class="note">The code works once, for {RELINK_HOURS} hours. Once {partner} uses it, the app on {partner}'s old phone stops working.</p>
  <div class="row">
    <button type="button" class="quiet" disabled={busy} onclick={make}>Make a code for {partner}</button>
  </div>
{/if}
<p class="problem" role="alert">{problem}</p>

<style>
  .code {
    font-family: var(--font-title);
    font-size: 2.1rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: var(--terracotta);
    font-variant-numeric: lining-nums;
  }

  .problem:empty {
    display: none;
  }
</style>
