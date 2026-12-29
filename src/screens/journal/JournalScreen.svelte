<script lang="ts">
  // Reisetagebuch (seit Phase 10): die Doppelseite eines erreichten Halts. Links die Postkarte, rechts, was das Paar
  // dort erlebt hat – Fotos als Abzüge, Notizen als Zettel, aufgedeckte Fragen kurz mit Herz, am Ende die Szene.
  // Alles kommt aus `journalPage` (src/lib/trip.ts): nur erledigte Aufgaben, nichts Verborgenes, keine Rätsel, keine
  // Aufgaben im echten Leben, keine Geschenke. Unter der Postkarte liegen die Filme des Halts zum Wiederansehen. Nur erreichte Halte lassen sich aufschlagen und umblättern.
  import type { TripChapter } from '../../../shared/content-schema.ts';
  import type { HouseView } from '../../../shared/model.ts';
  import FilmIcon from '../../components/FilmIcon.svelte';
  import { filmsAt } from '../../film/due.ts';
  import { meetingAt } from '../../lib/boat.ts';
  import { namesOf } from '../../lib/house.ts';
  import { session, updateSettings } from '../../lib/session.svelte.ts';
  import { holdDots } from '../../lib/tasks.ts';
  import { arrivedCount, atSea, courseLine, journalPage, legsOf, nameInText, placeNoun, postcardKey, type TripRecord } from '../../lib/trip.ts';
  import { ui } from '../../lib/ui.svelte.ts';
  import Photo from '../today/Photo.svelte';
  import { spanLabel } from './dates.ts';
  import Postcard from './Postcard.svelte';
  import { tilt } from './tilt.ts';

  let { view, chapter, record, stop }: { view: HouseView; chapter: TripChapter; record: TripRecord; stop: number } = $props();

  const HEART = 'M12 20.5C4.5 15.2 2.5 11.5 4.3 8.3 6 5.4 9.9 5.5 12 8.4c2.1-2.900 6-3 7.700-.1 1.800 3.200-.2 6.900-7.700 12.200z';

  const legs = $derived(legsOf(chapter));
  const arrived = $derived(arrivedCount(record, chapter));
  // Ein Halt, den das Paar noch nicht erreicht hat, bleibt zu: Dann steht der letzte erreichte Halt offen.
  const index = $derived(Math.max(0, Math.min(stop, arrived - 1)));
  const leg = $derived(arrived > 0 ? (legs[index] ?? null) : null);
  const names = $derived(namesOf(view.players));
  const page = $derived(leg ? journalPage(record, chapter, leg, names, view.you) : null);
  const films = $derived(leg ? filmsAt(record, chapter, leg) : []);
  // Auf See gehört die Seite schon diesem Halt; seine Postkarte kommt erst, wenn das Paar dort ist.
  const sea = $derived(index === arrived - 1 && atSea(record, chapter));
  const meeting = $derived(leg ? meetingAt(record, chapter, leg)?.meeting : undefined);
  const days = $derived(page?.days ? spanLabel(page.days.from, page.days.to) : null);
  const before = $derived(index > 0 ? (legs[index - 1] ?? null) : null);
  const after = $derived(index + 1 < arrived ? (legs[index + 1] ?? null) : null);
  const firstQuestion = $derived(page ? page.items.findIndex((item) => item.kind === 'question') : -1);

  // Wer die Seite aufschlägt, hat die Postkarte gesehen: Home kündigt sie dann nicht mehr an.
  $effect(() => {
    if (!leg || sea) return;
    const key = postcardKey(view, chapter, leg.stop);
    const seen = session.settings.postcardsSeen;
    if (!seen.includes(key)) void updateSettings({ postcardsSeen: [...seen, key] });
  });

  function turnTo(to: number): void {
    ui.journal = { chapter: chapter.number, stop: to };
  }

  /** "Bao guessed it" bzw. "Both guessed it". */
  function heartText(hearts: readonly string[]): string {
    return hearts.length === 2 ? 'Both guessed it' : `${names[hearts[0] === 'b' ? 'b' : 'a']} guessed it`;
  }

</script>

<header class="dusk">
  <button type="button" class="back" onclick={() => (ui.journal = null)}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 5.500 8 12l6.500 6.500" /></svg>
    Back
  </button>
  {#if leg}
    <p class="eyebrow">Stop {index + 1} of {legs.length}</p>
    <h2>{leg.stop.name}{#if leg.stop.nameVi}<span class="vi" lang="vi">{leg.stop.nameVi}</span>{/if}</h2>
    <p class="note">{leg.stop.region}{days ? ` · ${days}` : ''}</p>
  {:else}
    <h2>Travel journal</h2>
  {/if}
</header>

<div class="page">
  {#if leg && page}
    <article class="book" data-testid="journal" data-stop={leg.stop.id} aria-label="Travel journal: {leg.stop.name}">
      <div class="spread">
        <section class="leaf left" aria-label="Postcard from {nameInText(leg.stop)}">
          {#if sea}
            <p class="empty" data-testid="journal-at-sea">You are still on the way to {nameInText(leg.stop)}. The postcard comes when you get there.</p>
          {:else}
            <Postcard stop={leg.stop} to="{names.a} & {names.b}" arrivedAt={page.days?.from ?? null} vehicle={placeNoun(chapter) === 'boat' ? 'boat' : 'bus'} />
          {/if}
          {#if films.length > 0}
            <ul class="films" aria-label="Films from {nameInText(leg.stop)}">
              {#each films as film (film.id)}
                <li>
                  <button type="button" class="plain" data-testid="journal-film" data-film={film.id} aria-label="Watch the film: {film.title}" onclick={() => (ui.film = film.id)}>
                    <FilmIcon />
                    <span class="title">{film.title}</span>
                    <span class="hint">Watch</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="leaf right" aria-label="Memories from {nameInText(leg.stop)}">
          <span class="stitches" aria-hidden="true"></span>

          {#if meeting}
            <section class="scene met" data-testid="journal-meeting">
              <h3>{meeting.title}</h3>
              <p>{meeting.text}</p>
            </section>
          {/if}

          {#each page.items as item, i (item.n)}
            {@const course = item.kind === 'question' ? courseLine(chapter, record.done[item.n - 1]?.taskId ?? '', names) : null}
            {#if item.kind === 'shared' && item.shared.kind === 'photo'}
              <div class="item" data-testid="journal-item" data-kind="photo" data-task={item.shared.taskId}>
                <p class="eyebrow">{item.shared.title}</p>
                <div class="prints">
                  {#each item.shared.entries as entry (entry.slot)}
                    {#if entry.photo}
                      <figure class="print" style:--tilt="{tilt(entry.photo.id, 2.2)}deg">
                        <Photo photo={entry.photo} alt={entry.text ?? `${entry.name}'s photo`} />
                        <figcaption>
                          {#if entry.text}<span class="cap">{entry.text}</span>{/if}
                          <span class="by">{entry.name}</span>
                        </figcaption>
                      </figure>
                    {/if}
                  {/each}
                </div>
              </div>
            {:else if item.kind === 'shared'}
              <div class="item" data-testid="journal-item" data-kind="note" data-task={item.shared.taskId}>
                <p class="eyebrow">{item.shared.title}</p>
                {#each item.shared.entries as entry (entry.slot)}
                  {#if entry.text}
                    <blockquote class="slip" style:--tilt="{tilt(`${item.shared.taskId}-${entry.slot}`, 1.6)}deg">
                      <p class="text">{entry.text}</p>
                      <footer>— {entry.name}</footer>
                    </blockquote>
                  {/if}
                {/each}
              </div>
            {:else}
              <div class="item ask" data-testid="journal-item" data-kind="question" data-n={item.n}>
                {#if i === firstQuestion}<p class="eyebrow">We asked each other</p>{/if}
                <h3>{holdDots(item.memory.question)}</h3>
                <dl>
                  {#each [view.you, view.you === 'a' ? 'b' : 'a'] as const as slot (slot)}
                    <div>
                      <dt>{names[slot]}</dt>
                      <dd data-slot={slot}>{item.memory.answers[slot]}</dd>
                    </div>
                  {/each}
                </dl>
                {#if course}<p class="course" data-testid="journal-course">{course}</p>{/if}
                {#if item.memory.hearts.length > 0}
                  <p class="hearts" data-testid="journal-hearts">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={HEART} /></svg>
                    {heartText(item.memory.hearts)}
                  </p>
                {/if}
              </div>
            {/if}
          {/each}

          {#if page.items.length === 0}
            <p class="empty" data-testid="journal-empty">Nothing pasted in here yet. Photos, notes and the questions you answer together find their way onto this page.</p>
          {/if}

          {#if page.scene}
            <section class="scene" data-testid="journal-scene">
              <h3>{page.scene.title}</h3>
              <p>{page.scene.text}</p>
            </section>
          {:else}
            <p class="pending" data-testid="journal-pending">This page is finished when you leave {nameInText(leg.stop)}.</p>
          {/if}
        </section>
      </div>
    </article>

    <nav class="turn" aria-label="Turn the page">
      {#if before}
        <button type="button" class="quiet prev" data-testid="journal-prev" aria-label="Previous stop: {before.stop.name}" onclick={() => turnTo(before.index)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 5.500 8 12l6.500 6.500" /></svg>
          <span>{before.stop.name}</span>
        </button>
      {/if}
      {#if after}
        <button type="button" class="quiet next" data-testid="journal-next" aria-label="Next stop: {after.stop.name}" onclick={() => turnTo(after.index)}>
          <span>{after.stop.name}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 5.500 16 12l-6.500 6.500" /></svg>
        </button>
      {/if}
    </nav>
  {:else}
    <section class="panel" data-testid="journal">
      <p>The journal fills up with the first stop of the trip.</p>
    </section>
  {/if}
</div>

<style>
  /* Kopf: ein ruhiger Umriss auf dem Abendhimmel, darunter Halt und Ort. */
  .dusk {
    gap: 4px;
  }

  .back {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 6px;
    padding: 0 16px 0 10px;
    background: transparent;
    color: var(--cream);
    box-shadow: inset 0 0 0 2px var(--cream-deep);
  }

  .back svg,
  .turn svg {
    width: 20px;
    height: 20px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.400;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .dusk .eyebrow {
    color: var(--lantern);
  }

  .dusk h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 12px;
  }

  .dusk .vi {
    color: var(--lantern);
    font-size: 1.2rem;
  }

  .page {
    padding-bottom: 36px;
  }

  /* Das Buch: Leineneinband mit Heftnaht, darin zwei Seiten Papier. */
  .book {
    position: relative;
    padding: 10px;
    border-radius: 20px;
    background: linear-gradient(160deg, color-mix(in srgb, var(--petrol) 82%, var(--cream)), color-mix(in srgb, var(--petrol) 80%, var(--ink)));
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--cream) 22%, transparent),
      0 20px 32px -18px color-mix(in srgb, var(--ink) 85%, transparent),
      0 3px 6px -2px color-mix(in srgb, var(--ink) 40%, transparent);
  }

  .book::before {
    content: '';
    position: absolute;
    inset: 4px;
    border: 1.500px dashed color-mix(in srgb, var(--lantern) 55%, transparent);
    border-radius: 17px;
    pointer-events: none;
  }

  .spread {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-radius: 12px;
  }

  .leaf {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 18px;
    padding: 20px 18px 22px;
    background: color-mix(in srgb, var(--lantern) 9%, var(--cream));
  }

  .left {
    border-radius: 12px 12px 0 0;
  }

  .right {
    border-radius: 0 0 12px 12px;
  }

  /* Falz: Beide Seiten dunkeln zur Mitte hin ab, entlang der Naht verlaufen Stiche. */
  .left::after,
  .right::before {
    content: '';
    position: absolute;
    pointer-events: none;
  }

  .left::after {
    inset: auto 0 0;
    height: 38px;
    background: linear-gradient(to bottom, transparent, color-mix(in srgb, var(--ink) 15%, transparent));
  }

  .right::before {
    inset: 0 0 auto;
    height: 38px;
    background: linear-gradient(to top, transparent, color-mix(in srgb, var(--ink) 17%, transparent));
  }

  .stitches {
    position: absolute;
    top: -1px;
    right: 14px;
    left: 14px;
    border-top: 2px dashed color-mix(in srgb, var(--ink) 30%, transparent);
    pointer-events: none;
  }

  @media (min-width: 720px) {
    .spread {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .left {
      border-radius: 12px 0 0 12px;
    }

    .right {
      border-radius: 0 12px 12px 0;
    }

    .left::after {
      inset: 0 0 0 auto;
      width: 38px;
      height: auto;
      background: linear-gradient(to right, transparent, color-mix(in srgb, var(--ink) 15%, transparent));
    }

    .right::before {
      inset: 0 auto 0 0;
      width: 38px;
      height: auto;
      background: linear-gradient(to left, transparent, color-mix(in srgb, var(--ink) 17%, transparent));
    }

    .stitches {
      top: 14px;
      right: auto;
      bottom: 14px;
      left: -1px;
      border-top: 0;
      border-left: 2px dashed color-mix(in srgb, var(--ink) 30%, transparent);
    }
  }

  /* Filme: je einer als Streifen Papier unter der Postkarte. */
  .films {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .films button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 8px 16px 8px 14px;
    border-radius: 10px;
    background: var(--cream);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--wood) 16%, transparent),
      0 8px 14px -12px color-mix(in srgb, var(--ink) 70%, transparent);
    color: var(--petrol);
    text-align: left;
  }

  .films .title {
    flex: 1;
    min-width: 0;
    font-family: var(--font-title);
    font-size: 1.1rem;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .films .hint {
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-weight: 700;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  /* Fotos: Abzüge mit hellem Rand, leicht schief, mit Klebestreifen an den Ecken. */
  .prints {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 8px 0 4px;
  }

  .print {
    position: relative;
    margin: 0;
    padding: 9px 9px 0;
    border-radius: 3px;
    background: var(--cream);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--wood) 16%, transparent),
      0 12px 18px -12px color-mix(in srgb, var(--ink) 80%, transparent),
      0 2px 3px color-mix(in srgb, var(--ink) 22%, transparent);
    transform: rotate(var(--tilt, 0deg));
  }

  .print:nth-child(odd) {
    margin-right: 7%;
  }

  .print:nth-child(even) {
    margin-left: 7%;
  }

  .print::before,
  .print::after {
    content: '';
    position: absolute;
    top: -8px;
    width: 50px;
    height: 17px;
    background: color-mix(in srgb, var(--lantern) 62%, transparent);
    clip-path: polygon(0 0, 5% 25%, 0 50%, 5% 75%, 0 100%, 100% 100%, 95% 75%, 100% 50%, 95% 25%, 100% 0);
  }

  .print::before {
    left: -15px;
    transform: rotate(-36deg);
  }

  .print::after {
    right: -15px;
    transform: rotate(36deg);
  }

  .print :global(.photo) {
    border-radius: 1px;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 25%, transparent);
  }

  figcaption {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 9px 3px 11px;
  }

  .cap {
    font-family: var(--font-title);
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--petrol);
    overflow-wrap: anywhere;
  }

  .by {
    color: var(--ink-soft);
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  /* Notizen: Zettel in Laternengelb, mit einer abgerundeten Ecke. */
  .slip {
    margin: 4px 0 0;
    padding: 16px 18px 12px;
    border-radius: 3px 3px 16px 3px;
    background: color-mix(in srgb, var(--lantern) 34%, var(--cream));
    box-shadow:
      0 10px 16px -12px color-mix(in srgb, var(--ink) 75%, transparent),
      0 1px 2px color-mix(in srgb, var(--ink) 22%, transparent);
    transform: rotate(var(--tilt, 0deg));
  }

  .slip + .slip {
    margin-top: 12px;
  }

  .text {
    font-family: var(--font-title);
    font-size: 1.15rem;
    line-height: 1.45;
    color: var(--ink);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .slip footer {
    margin-top: 8px;
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-weight: 700;
    text-align: right;
  }

  /* Fragen: eine kurze Karte mit den beiden Antworten und dem Herz. */
  .ask {
    gap: 8px;
    padding: 14px 16px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--cream-deep) 70%, var(--cream));
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--wood) 16%, transparent),
      0 8px 14px -12px color-mix(in srgb, var(--ink) 70%, transparent);
  }

  .ask h3 {
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }

  dl {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
  }

  dl div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 10px;
  }

  dt {
    min-width: 4.500em;
    color: var(--ink-soft);
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  dd {
    margin: 0;
    flex: 1;
    min-width: 0;
    font-family: var(--font-title);
    font-size: 1.05rem;
    color: var(--petrol);
    overflow-wrap: anywhere;
  }

  .hearts {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--terracotta);
    font-size: 0.95rem;
    font-weight: 700;
  }

  .hearts svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  .empty {
    padding: 22px 18px;
    border: 2px dashed color-mix(in srgb, var(--ink-soft) 40%, transparent);
    border-radius: 12px;
    color: var(--ink-soft);
    font-family: var(--font-title);
    text-align: center;
  }

  /* Die Szene schließt den Halt ab, durch eine feine Linie vom Rest getrennt. */
  /* Wem sie im Hafen begegnet sind, steht vor allem anderen auf der Seite. */
  .scene.met {
    margin: 0 0 18px;
  }

  .course {
    color: var(--petrol);
    font-weight: 700;
  }

  .scene {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 16px;
    border-top: 1px solid color-mix(in srgb, var(--ink-soft) 40%, transparent);
  }

  .scene h3 {
    font-size: 1.25rem;
  }

  .scene p {
    font-family: var(--font-title);
    font-size: 1.02rem;
    line-height: 1.55;
    color: var(--ink);
  }

  .pending {
    padding-top: 14px;
    border-top: 1px solid color-mix(in srgb, var(--ink-soft) 40%, transparent);
    color: var(--ink-soft);
    font-family: var(--font-title);
    text-align: center;
  }

  /* Umblättern: je ein Knopf zum vorigen und zum nächsten erreichten Halt. */
  .turn {
    display: flex;
    gap: 12px;
  }

  .turn button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 48%;
    min-width: var(--tap);
  }

  .turn button span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .prev {
    padding: 0 18px 0 10px;
  }

  .next {
    margin-left: auto;
    padding: 0 10px 0 18px;
  }
</style>
