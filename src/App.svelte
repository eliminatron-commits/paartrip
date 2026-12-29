<script lang="ts">
  // Gerüst der App: Kopfleiste, der Bildschirm des gewählten Reiters, untere Leiste. Über allem liegen
  // der Update-Hinweis und – wenn ein Meilenstein erreicht ist – dessen Szene; am Anfang eines Kapitels sein Auftakt.
  import Pairing from './components/Pairing.svelte';
  import SyncNotice from './components/SyncNotice.svelte';
  import TabBar from './components/TabBar.svelte';
  import TopBar from './components/TopBar.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import FurtherAlong from './components/FurtherAlong.svelte';
  import { isTrip } from '../shared/content-schema.ts';
  import { content as everything } from './lib/content.ts';
  import { awaitsMyConfirm, chapterFor, myTurn, nextMove, openMoves, pastChapters, unseenMilestone } from './lib/house.ts';
  import { openingFor } from './lib/opening.ts';
  import { session } from './lib/session.svelte.ts';
  import { todayWaits } from './lib/tasks.ts';
  import { contentFor } from './lib/trip.ts';
  import { filmDue, findFilm } from './film/due.ts';
  import { noted } from './film/seen.ts';
  import { arrive } from './lib/motion.ts';
  import { setMusicScreen } from './lib/audio.ts';
  import { ui } from './lib/ui.svelte.ts';
  import FilmScene from './screens/film/FilmScene.svelte';
  import GiftsScreen from './screens/gifts/GiftsScreen.svelte';
  import HomeScreen from './screens/home/HomeScreen.svelte';
  import PastChapterScreen from './screens/home/PastChapterScreen.svelte';
  import WaitingHome from './screens/home/WaitingHome.svelte';
  import JournalScreen from './screens/journal/JournalScreen.svelte';
  import MilestoneScene from './screens/milestone/MilestoneScene.svelte';
  import OpeningScene from './screens/opening/OpeningScene.svelte';
  import SettingsScreen from './screens/settings/SettingsScreen.svelte';
  import TodayScreen from './screens/today/TodayScreen.svelte';

  const view = $derived(session.status === 'paired' ? session.view : null);
  // Auf einer Seereise bestimmt das Paar den Kurs mit: Ab hier gelten überall die Inseln und Texte, die es gewählt hat.
  const content = $derived(contentFor(view, everything));
  const chapter = $derived(view ? chapterFor(view, content) : null);
  /** Das Dach des ersten Kapitels: Dort beginnt jedes Haus. */
  const roof = everything.chapters[0]?.roof;
  const moves = $derived(view ? openMoves(view, session.queued) : []);
  const move = $derived(nextMove(moves));
  const milestone = $derived(view ? unseenMilestone(view, session.queued) : null);
  const opening = $derived(view && chapter ? openingFor(view, chapter, [...session.settings.openingsSeen, ...ui.openingsLeft]) : null);
  /**
   * Ein Film kommt von selbst. Der vor der Szene eines Meilensteins gehört zu ihr und kommt immer; jeder andere wartet, bis nichts
   * ansteht, und nur einer je Öffnen der App – der nächste liegt als stiller Knopf auf Home.
   */
  const due = $derived(view && chapter && view.players.b && ui.film === null ? filmDue(view, chapter, noted('filmsShown'), session.queued) : null);
  const beforeScene = $derived(due?.when.at === 'milestone');
  const free = $derived(!opening && !ui.departing && !ui.settings && ui.placing === null && !ui.filmOffered);
  // Vor dem Zeichnen: Sonst stünde die Szene, vor die er gehört, einen Augenblick lang da.
  $effect.pre(() => {
    if (!due || (!beforeScene && !free)) return;
    ui.filmOffered = true;
    ui.film = due.id;
  });
  const film = $derived(ui.film ? findFilm(content, ui.film) : null);

  const waiting = $derived({
    home: myTurn(moves),
    today: view && chapter ? todayWaits(view, chapter, session.queued, content) : false,
    gifts: view ? view.coupons.some((c) => awaitsMyConfirm(c, view.you)) : false,
  });

  /** Das abgeschlossene Kapitel, dessen Haus Home gerade zeigt – falls es dieses Bündel kennt. */
  const visiting = $derived(view && ui.pastChapter !== null ? (pastChapters(view, content).find((p) => p.record.number === ui.pastChapter) ?? null) : null);

  /**
   * Die offene Seite des Reisetagebuchs: aus der laufenden Reise (die Sicht) oder einer abgeschlossenen (ihr Eintrag in
   * `past`, ganz gefahren). Nur, wenn das Bündel das Kapitel als Reise kennt.
   */
  const journal = $derived.by(() => {
    const open = ui.journal;
    if (!view || !open) return null;
    if (open.chapter === view.chapter) return chapter && isTrip(chapter) ? { chapter, record: view, stop: open.stop } : null;
    const past = pastChapters(view, content).find((p) => p.record.number === open.chapter);
    return past && isTrip(past.chapter) ? { chapter: past.chapter, record: { ...past.record, ended: true }, stop: open.stop } : null;
  });

  // Mit einem neuen Kapitel gilt, was ein Stück im alten Haus suchte, nicht mehr. Die Nummer ist ein Wert, kein Objekt:
  // Der Effekt läuft nur beim Wechsel, nicht bei jedem Abgleich.
  const chapterNumber = $derived(view?.chapter ?? null);
  $effect(() => {
    void chapterNumber;
    ui.placing = null;
    ui.pastChapter = null;
    ui.journal = null;
  });

  // Die Musik folgt dem Bildschirm: bei den Aufgaben ein anderes Lied als im Haus.
  $effect(() => {
    setMusicScreen(ui.settings ? 'settings' : view ? ui.tab : 'welcome');
  });

  /**
   * Die Aufgabe auf Today, wenn Today gerade zu sehen ist (nicht hinter den Einstellungen). Als Wert: Der Effekt unten läuft nur, wenn eine neue erscheint, nicht bei jedem Abgleich.
   * Wer die App abends weit unten auf Today verlässt, sähe die neue Aufgabe morgens sonst nicht – sie steht ganz oben.
   */
  const shownTask = $derived(ui.tab === 'today' && !ui.settings ? (view?.task?.taskId ?? null) : null);

  // Ein neuer Bildschirm beginnt oben, ebenso eine neue Aufgabe und der Reiter, auf den man noch einmal tippt.
  let main = $state<HTMLElement | null>(null);
  $effect(() => {
    void ui.tab;
    void ui.settings;
    void ui.pastChapter;
    void ui.journal;
    void ui.visits;
    void shownTask;
    main?.scrollTo(0, 0);
  });
</script>

<!-- Wer die App wieder öffnet (iOS holt sie nur aus dem Hintergrund zurück), darf wieder einen Film angeboten bekommen. -->
<svelte:document
  onvisibilitychange={() => {
    if (document.visibilityState === 'visible' && ui.film === null) ui.filmOffered = false;
  }}
/>

<!-- Unter einem Film ruht die App: nicht zu sehen, nicht zu bedienen, und ihre Zeichnungen werden nicht mitgerechnet. -->
<div class="app" class:resting={film !== null} inert={film !== null}>
  <TopBar />
  <SyncNotice />

  <main bind:this={main}>
    <!-- Beim Wechsel des Bildschirms blendet der neue weich auf. -->
    {#key ui.settings ? 'settings' : ui.tab === 'home' && journal ? `journal-${journal.chapter.number}-${journal.stop}` : ui.tab === 'home' && visiting ? `past-${visiting.record.number}` : ui.tab}
      <div class="screen" in:arrive>
        {#if ui.settings}
          <SettingsScreen />
        {:else if session.status === 'unpaired'}
          <!-- Willkommen: Über dem Blatt steht schon das Dach des Hauses, in das die beiden einziehen. -->
          <div class="dusk welcome" aria-hidden="true">
            {#if roof}<svg viewBox={roof.viewBox}>{@html roof.body}</svg>{/if}
          </div>
          <div class="page"><Pairing /></div>
        {:else if view}
          <!-- Frühere Kapitel und Geschenke gehen immer – auch, wenn dieses Bündel das laufende Kapitel (`chapter`) noch nicht kennt. -->
          {#if ui.tab === 'home' && journal}
            <JournalScreen {view} chapter={journal.chapter} record={journal.record} stop={journal.stop} />
          {:else if ui.tab === 'home' && visiting}
            <PastChapterScreen {view} entry={visiting} />
          {:else if ui.tab === 'gifts'}
            <GiftsScreen {view} {chapter} />
          {:else if ui.tab === 'home' && chapter}
            <HomeScreen {view} {chapter} {content} {move} />
          {:else if ui.tab === 'home'}
            <WaitingHome {view} {content} />
          {:else if chapter}
            <TodayScreen {view} {chapter} {content} {move} />
          {:else}
            <div class="page">
              <section class="panel"><FurtherAlong /></section>
            </div>
          {/if}
        {/if}
      </div>
    {/key}
  </main>

  {#if view && !ui.settings}
    <TabBar {waiting} />
  {:else}
    <!-- Ohne untere Leiste endet der Inhalt über dem Home-Indikator. -->
    <div class="floor"></div>
  {/if}
  <!-- Über der unteren Leiste – und über dem Knopf des Auftakts, der auch aus den Einstellungen heraus erscheinen kann. -->
  <UpdateBanner raised={view !== null && (!ui.settings || opening !== null)} />

  {#if film || beforeScene}
    <!-- Szene und Auftakt warten, bis der Film vorbei ist. -->
  {:else if view && chapter && milestone && view.players.b}
    {#key milestone.at}
      <MilestoneScene {view} {chapter} {milestone} />
    {/key}
  {:else if view && chapter && opening}
    <OpeningScene {view} {chapter} {opening} />
  {/if}
</div>
{#if film}
  {#key film.film.id}<FilmScene {...film} />{/key}
{/if}

<style>
  .app {
    height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  /* Erst, wenn der Film ganz aufgeblendet ist (FilmScene, .cover). */
  .resting {
    visibility: hidden;
    transition: visibility 0s 0.4s;
  }

  main {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }

  .floor {
    flex: none;
    height: var(--safe-bottom);
  }

  /* Das Dach steht mittig im Himmel; sein unterer Rand verschwindet hinter dem Blatt. */
  .welcome {
    align-items: center;
    padding-top: 10px;
    padding-bottom: 0;
  }

  .welcome svg {
    display: block;
    width: min(100%, 420px);
    margin-bottom: 10px;
  }
</style>
