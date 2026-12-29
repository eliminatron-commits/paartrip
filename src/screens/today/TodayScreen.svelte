<script lang="ts">
  // Today: die eine aktuelle Aufgabe. Offen zeigt sie den Baustein ihrer Art; erledigt bleibt sie stehen, bis
  // die nächste erscheint – frühestens am folgenden Tag. Darunter: der Stand, der Weg zum Bauzug und die
  // aufgedeckten Antworten der letzten Frage.
  import type { Chapter, Content } from '../../../shared/content-schema.ts';
  import { type HouseView, otherSlot } from '../../../shared/model.ts';
  import { buildEvery } from '../../../shared/rules.ts';
  import { type Move, namesOf } from '../../lib/house.ts';
  import { session } from '../../lib/session.svelte.ts';
  import { lastShared, reveals, today } from '../../lib/tasks.ts';
  import { courseLine, placeNoun } from '../../lib/trip.ts';
  import { go } from '../../lib/ui.svelte.ts';
  import KnowMeTask from './KnowMeTask.svelte';
  import PuzzleTask from './PuzzleTask.svelte';
  import RealLifeTask from './RealLifeTask.svelte';
  import Reveal from './Reveal.svelte';
  import SharedCard from './SharedCard.svelte';
  import ShareTask from './ShareTask.svelte';

  let { view, chapter, content, move }: { view: HouseView; chapter: Chapter; content: Content; move: Move | null } = $props();

  const partner = $derived(view.players[otherSlot(view.you)]);
  const name = $derived(partner?.name ?? 'Your partner');
  const now = $derived(today(view, chapter));
  const unveiled = $derived(reveals(view, chapter, session.queued, content));
  const shared = $derived(lastShared(view, content));
  const total = $derived(chapter.tasks.length);
  const done = $derived(view.done.length);
  // Im Bus statt im Haus; kommt der Bauzug nicht mit jeder Aufgabe, sagt der Text, mit welcher.
  const noun = $derived(placeNoun(chapter));
  const every = $derived(buildEvery(chapter));
  const WHERE = { house: 'at home', bus: 'in the bus', boat: 'on the boat' };
  const ORDINALS = ['', '', 'second', 'third', 'fourth', 'fifth'];
</script>

<header class="dusk">
  <h2>Today</h2>
  {#if partner}
    <p class="note" data-testid="today-progress">{done} of {total} tasks done.</p>
  {/if}
</header>
<div class="page">
  {#if !partner}
    <section class="panel">
      <p>Once your partner has moved in, a small task for the two of you waits here.</p>
    </section>
  {:else}
    {#if now && !now.done}
      <!-- Mit der Aufgabe wechselt der ganze Baustein, samt allem, was darin angefangen wurde. -->
      {#key now.task.taskId}
        {#if now.spec.type === 'puzzle'}
          <PuzzleTask spec={now.spec} you={view.you} partner={name} />
        {:else if now.spec.type === 'knowme'}
          <KnowMeTask task={now.task} spec={now.spec} you={view.you} names={namesOf(view.players)} />
        {:else if now.spec.type === 'share'}
          <ShareTask task={now.task} spec={now.spec} you={view.you} partner={name} />
        {:else}
          <RealLifeTask task={now.task} spec={now.spec} you={view.you} partner={name} />
        {/if}
      {/key}
    {:else if now}
      <section class="panel" aria-labelledby="done-title" data-testid="task-done">
        {#if view.nextTaskOn}
          <h2 id="done-title">Done for today</h2>
          <p>You finished this one together. A new task arrives tomorrow.</p>
        {:else}
          <h2 id="done-title">That was the last one</h2>
          <p>You finished every task of this chapter together.</p>
        {/if}
      </section>
    {:else if view.task}
      <section class="panel">
        <p>This task is newer than this version of the app. Please update it in the settings.</p>
      </section>
    {:else}
      <section class="panel">
        <p>A small task for the two of you is on its way.</p>
      </section>
    {/if}

    {#if move}
      <section class="panel" aria-labelledby="build-title">
        <h2 id="build-title">Something waits {WHERE[noun]}</h2>
        <p>{every > 1 ? `Every ${ORDINALS[every]} finished task brings` : 'A finished task brings'} a new piece for the {noun}.</p>
        <div class="row">
          <button type="button" class="quiet" onclick={() => go('home')}>Go to the {noun}</button>
        </div>
      </section>
    {/if}

    {#if shared}
      <SharedCard {shared} you={view.you} />
    {/if}

    {#each unveiled as reveal (reveal.taskId)}
      <Reveal {reveal} partner={name} course={courseLine(chapter, reveal.taskId, namesOf(view.players))} />
    {/each}
  {/if}
</div>
