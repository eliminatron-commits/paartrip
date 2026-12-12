<script lang="ts">
  // Kennst-du-mich als Tagesaufgabe: Jeder beantwortet die Frage für sich und tippt, was der andere sagt.
  // Aufgedeckt wird erst, wenn beide abgegeben haben (Reveal.svelte) – bis dahin erfährt dieses Gerät vom
  // anderen nur, dass er abgegeben hat. Die Eingabe folgt der Antwortart der Frage (shared/knowme.ts).
  import type { KnowMeTask } from '../../../shared/content-schema.ts';
  import { isOrder, SCALE_MAX, WHO_PICKS, type WhoPick } from '../../../shared/knowme.ts';
  import { type ActiveTaskView, type KnowMeAnswer, otherSlot, type Slot } from '../../../shared/model.ts';
  import { answerText, type Names } from '../../lib/house.ts';
  import { dispatch, session, updateSettings } from '../../lib/session.svelte.ts';
  import { holdDots, taskSent } from '../../lib/tasks.ts';

  let { task, spec, you, names }: { task: ActiveTaskView; spec: KnowMeTask; you: Slot; names: Names } = $props();

  const partner = $derived(names[otherSlot(you)]);
  const progress = $derived(task.progress.type === 'knowme' ? task.progress : null);
  const sent = $derived(taskSent(session.queued, 'knowme.submit', spec.id));
  const kind = $derived(spec.answer.kind);
  const options = $derived(spec.answer.kind === 'choice' ? spec.answer.options : null);
  /** Genau zwei Antworten: als "Dies oder das" nebeneinander. */
  const either = $derived(options?.length === 2);
  const items = $derived(spec.answer.kind === 'rank' ? spec.answer.items : []);
  const maxLength = $derived(spec.answer.kind === 'text' || spec.answer.kind === 'sentence' ? spec.answer.maxLength : 0);
  /** Wer von uns: zuerst ich, dann der andere, dann beide. */
  const picks = $derived<WhoPick[]>([you, otherSlot(you), 'both']);
  const scale = Array.from({ length: SCALE_MAX }, (_, i) => i + 1);

  const EYEBROW: Record<KnowMeTask['answer']['kind'], string> = {
    choice: 'Know me?',
    text: 'Know me?',
    sentence: 'Finish the sentence',
    who: 'Which of us?',
    scale: 'On a scale',
    rank: 'Your ranking',
  };
  const eyebrow = $derived(either ? 'This or that?' : EYEBROW[kind]);

  // Zwischenstand: was schon gewählt, getippt oder sortiert ist, übersteht einen Wechsel in den Messenger.
  // Je Antwortart: Auswahl und Skala eine Zahl, Text ein Text, Wer ein Spieler oder "both", Rangliste die bisher
  // angetippten Dinge in ihrer Reihenfolge.
  type Entry = number | string | number[] | null;
  interface Entered {
    own: Entry;
    guess: Entry;
  }
  function usable(entry: unknown): Entry {
    switch (spec.answer.kind) {
      case 'choice':
        return typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry < spec.answer.options.length ? entry : null;
      case 'text':
      case 'sentence':
        return typeof entry === 'string' ? entry : null;
      case 'who':
        return typeof entry === 'string' && (WHO_PICKS as readonly string[]).includes(entry) ? entry : null;
      case 'scale':
        return typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= SCALE_MAX ? entry : null;
      case 'rank': {
        const size = spec.answer.items.length;
        // Angefangen: verschiedene Dinge der Liste, höchstens alle.
        return Array.isArray(entry) && entry.every((i) => Number.isInteger(i) && i >= 0 && i < size) && new Set(entry).size === entry.length ? [...entry] : null;
      }
    }
  }
  function restored(): Entered {
    const draft = session.settings.draft;
    const value = draft?.taskId === spec.id ? (draft.value as Partial<Entered> | null) : null;
    return { own: usable(value?.own), guess: usable(value?.guess) };
  }
  let entered = $state(restored());
  const keep = (): void => void updateSettings({ draft: { taskId: spec.id, value: $state.snapshot(entered) } });
  function set(which: 'own' | 'guess', entry: Entry): void {
    entered[which] = entry;
    keep();
  }

  function answer(entry: Entry): KnowMeAnswer | null {
    switch (spec.answer.kind) {
      case 'choice':
        return typeof entry === 'number' ? { kind: 'choice', option: entry } : null;
      case 'text':
      case 'sentence': {
        const text = typeof entry === 'string' ? entry.trim() : '';
        return text ? { kind: 'text', text } : null;
      }
      case 'who':
        return typeof entry === 'string' ? { kind: 'who', who: entry as WhoPick } : null;
      case 'scale':
        return typeof entry === 'number' ? { kind: 'scale', value: entry } : null;
      case 'rank':
        return Array.isArray(entry) && isOrder(entry, spec.answer.items.length) ? { kind: 'rank', order: [...entry] } : null;
    }
  }
  const own = $derived(answer(entered.own));
  const guess = $derived(answer(entered.guess));

  /** Rangliste: Antippen setzt das Ding auf den nächsten Platz; nochmal Antippen nimmt es heraus, die übrigen rücken auf. */
  function toggleRank(which: 'own' | 'guess', item: number): void {
    const order = Array.isArray(entered[which]) ? (entered[which] as number[]) : [];
    set(which, order.includes(item) ? order.filter((i) => i !== item) : [...order, item]);
  }
  const placeOf = (which: 'own' | 'guess', item: number): number | null => {
    const order = entered[which];
    const place = Array.isArray(order) ? order.indexOf(item) : -1;
    return place >= 0 ? place + 1 : null;
  };

  const whoLabel = (pick: WhoPick): string => (pick === 'both' ? 'Both of us' : names[pick]);

  async function submit(): Promise<void> {
    if (!own || !guess) return;
    await dispatch({ type: 'knowme.submit', taskId: spec.id, own, guess });
  }
</script>

{#snippet radio(which: 'own' | 'guess', value: number | string, label: string, cls: string)}
  <button type="button" class="plain {cls}" class:picked={entered[which] === value} role="radio" aria-checked={entered[which] === value} onclick={() => set(which, value)}>
    {label}
  </button>
{/snippet}

{#snippet field(which: 'own' | 'guess', legend: string)}
  {#if options}
    <fieldset data-testid="knowme-{which}" class:either>
      <legend>{legend}</legend>
      {#each options as option, index (index)}
        {@render radio(which, index, option, either ? 'option card' : 'option')}
      {/each}
    </fieldset>
  {:else if kind === 'who'}
    <fieldset data-testid="knowme-{which}">
      <legend>{legend}</legend>
      {#each picks as pick (pick)}
        {@render radio(which, pick, whoLabel(pick), 'option')}
      {/each}
    </fieldset>
  {:else if spec.answer.kind === 'scale'}
    <fieldset data-testid="knowme-{which}" class="scale">
      <legend>{legend}</legend>
      <div class="steps">
        {#each scale as value (value)}
          {@render radio(which, value, String(value), 'option step')}
        {/each}
      </div>
      <p class="ends"><span>1 · {spec.answer.low}</span><span>{SCALE_MAX} · {spec.answer.high}</span></p>
    </fieldset>
  {:else if kind === 'rank'}
    <fieldset data-testid="knowme-{which}" class="rank">
      <legend>{legend}</legend>
      {#each items as item, index (index)}
        {@const place = placeOf(which, index)}
        <button type="button" class="plain option ranked" class:picked={place !== null} aria-pressed={place !== null} data-place={place ?? ''} onclick={() => toggleRank(which, index)}>
          <span class="place" aria-hidden="true">{place ?? ''}</span>
          <span>{item}</span>
        </button>
      {/each}
    </fieldset>
  {:else}
    <label data-testid="knowme-{which}">
      {legend}
      <!-- Gesichert wird bei jedem Zeichen, nicht erst beim Verlassen des Felds: Wechselt man mitten im Tippen in den
           Messenger, beendet iOS die App, ohne dass das Feld je verlassen wurde. -->
      <input
        type="text"
        maxlength={maxLength}
        autocomplete="off"
        placeholder={kind === 'sentence' ? '…' : undefined}
        value={typeof entered[which] === 'string' ? entered[which] : ''}
        oninput={(event) => set(which, event.currentTarget.value)}
      />
    </label>
  {/if}
{/snippet}

<section class="panel" aria-labelledby="task-title" data-testid="task" data-task={spec.id} data-type="knowme" data-answer={either ? 'either' : kind}>
  <p class="eyebrow">{eyebrow}</p>
  <h2 id="task-title">{holdDots(spec.question)}</h2>

  {#if progress?.mine}
    <p>
      You said <strong>{answerText(spec, progress.mine.own, names)}</strong> and guessed <strong>{answerText(spec, progress.mine.guess, names)}</strong> for {partner}.
    </p>
    <p class="note" data-testid="task-waiting">Now it's {partner}'s turn. Both answers are unveiled once {partner} is in.</p>
  {:else if sent}
    <p class="note" data-testid="task-sent">Your answers are saved on this phone. They're on their way.</p>
  {:else}
    <p>
      {#if kind === 'rank'}
        Tap them in order, favourite first – tap again to take one back. Then guess how {partner} ranks them.
      {:else if kind === 'sentence'}
        Finish the sentence for yourself, then guess how {partner} will finish it.
      {:else}
        Answer for yourself, then guess what {partner} will say.
      {/if}
      Your answers stay hidden until both of you are in.
    </p>
    {#if progress?.theirsSubmitted}<p class="note" data-testid="partner-in">{partner} has already answered.</p>{/if}
    {@render field('own', kind === 'rank' ? 'Your ranking' : 'Your answer')}
    {@render field('guess', kind === 'rank' ? `How will ${partner} rank them?` : kind === 'sentence' ? `How will ${partner} finish it?` : `What will ${partner} say?`)}
    <div class="row">
      <button type="button" disabled={!own || !guess} onclick={submit}>Lock it in</button>
    </div>
  {/if}
</section>

<style>
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 700;
  }

  .option {
    padding: 10px 16px;
    border-radius: 12px;
    background: var(--cream);
    box-shadow: inset 0 0 0 2px var(--ink-soft);
  }

  .option.picked {
    box-shadow: inset 0 0 0 3px var(--petrol);
    color: var(--petrol);
    font-weight: 700;
  }

  /* Dies oder das: zwei Karten nebeneinander. */
  fieldset.either {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  fieldset.either legend {
    grid-column: 1 / -1;
  }

  .card {
    min-height: 88px;
    font-family: var(--font-title);
    font-size: 1.15rem;
    line-height: 1.2;
  }

  /* Skala: zehn Felder in zwei Reihen, darunter, was die Enden bedeuten. */
  .steps {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 8px;
  }

  .step {
    padding: 10px 0;
    font-weight: 700;
    text-align: center;
  }

  .ends {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.9rem;
  }

  .ends span:last-child {
    text-align: right;
  }

  /* Rangliste: der Platz steht als Zahl vor dem Ding. */
  .ranked {
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
  }

  .place {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 2px var(--ink-soft);
    font-weight: 800;
  }

  .ranked.picked .place {
    background: var(--petrol);
    box-shadow: none;
    color: var(--cream);
  }
</style>
