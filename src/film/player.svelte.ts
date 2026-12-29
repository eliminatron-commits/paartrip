// Der Abspieler eines Films: laden, laufen lassen, anhalten – und in jedem Fall wieder zurück in die App. Hängenbleiben darf
// hier niemand: Fehlt die Grafik, bricht sie weg oder kommt kein Bild, geht es mit Standbildern oder nur mit den Texten weiter.
import { tick } from 'svelte';
import { startFilmAudio } from '../lib/audio.ts';
import { session, updateSettings } from '../lib/session.svelte.ts';
import type { Settings } from '../lib/store.ts';
import { ui } from '../lib/ui.svelte.ts';
import { captionsAt, cuesBetween, type Film, type FilmModule, type FilmScript, levelAt, type Loop, pageAt, shotAt } from './film.ts';
import { createMeter } from './meter.ts';
import { createFrameClock, createPlayback } from './playback.ts';
import { createQuality } from './quality.ts';

/** So lange darf beim Laden nichts vorangehen, bevor die ruhige Fassung einspringt. */
const STALL_MS = 6000;
/** So lange wartet der Film auf das Sichern des Merkers und auf die Rückgabe der Grafik. */
const SAVE_MS = 300;
const RESTORE_MS = 2000;
/** Überblendung zwischen zwei Standbildern. */
const DISSOLVE_MS = 900;
/** Nach dem Ende bewegt sich das Schlussbild noch so lange, dann ruht es: Es soll keinen Akku kosten. */
const AFTERGLOW_S = 30;
/** Hält an der Geste so lange niemand, darf der Bildschirm wieder von selbst ausgehen. */
const DOZE_S = 60;
const LOOPS: readonly Loop[] = ['waves', 'wind'];

/**
 * card: Titelkarte, der Tipp entsperrt den Ton · loading · film · paused: nach einem App-Wechsel · pages: ruhige Fassung,
 * weiter auf Tippen.
 */
export type Stage = 'card' | 'loading' | 'film' | 'paused' | 'pages';

export interface PlayerOptions {
  id: string;
  script: FilmScript;
  load: () => Promise<FilmModule>;
  /** Das Canvas, das gerade im Dokument steht. */
  canvas: () => HTMLCanvasElement | null;
  /** Nach jedem Bild: Texte und Abblende folgen der Filmzeit. */
  paint: (time: number) => void;
  /** Aus dem Tipp auf "Watch", noch bevor etwas geladen ist: Ab hier kommt der Film nicht mehr von selbst. */
  onStart: () => void;
  /** `later`: noch auf der Titelkarte verschoben; sonst gilt der Film als gesehen, auch wenn er übersprungen wurde. */
  onClose: (how: 'later' | 'seen') => void;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sichert Einstellungen, ohne dass der Film daran hängen kann: Das Gerät kann auch gar nicht speichern. */
async function save(patch: Partial<Settings>): Promise<void> {
  try {
    await Promise.race([updateSettings(patch), sleep(SAVE_MS)]);
  } catch (error) {
    console.error(error);
  }
}

export function createPlayer(options: PlayerOptions) {
  const { id, script } = options;
  const view = $state({
    stage: 'card' as Stage,
    /** Texte, die gerade im Bild stehen (Index im Drehbuch). */
    captions: [] as number[],
    gate: { open: false, fill: 0 },
    ended: false,
    page: 0,
    /** Hat die ruhige Fassung Bilder – oder nur die Texte im Abendhimmel? */
    pictures: false,
    /** Neues Canvas, wenn iOS das alte nicht zurückgibt. */
    canvasKey: 0,
    titleScale: 1,
    /** Beim letzten Mal endete die App mitten im Film. */
    failedBefore: session.settings.filmTries.includes(id),
    holding: false,
  });

  const clock = createFrameClock();
  const quality = createQuality();
  const meter = createMeter();
  let playback = createPlayback(script.seconds, script.gate ?? null);
  let module: FilmModule | null = null;
  let film: Film | null = null;
  let audio: ReturnType<typeof startFilmAudio> | null = null;
  let awake: { release(): Promise<void> } | null = null;
  let request = 0;
  let closed = false;
  let full = false;
  let breaks = 0;
  let lost = 0;
  /** Sekunden, die der Film schon auf die Geste wartet. */
  let still = 0;
  /** Sekunden seit dem Ende des Films. */
  let afterglow = 0;
  let size = { width: 0, height: 0 };
  let unlisten = () => {};

  const setTry = (on: boolean) => {
    const others = session.settings.filmTries.filter((entry) => entry !== id);
    return save({ filmTries: on ? [...others, id] : others });
  };

  function saveReport(finished: boolean): Promise<void> {
    if (!meter.frames) return Promise.resolve();
    return save({ filmReport: meter.report({ sharpness: quality.sharpness, changes: quality.changes, breaks, lost, finished }) });
  }

  /** iOS sperrt den Bildschirm nach 30 Sekunden ohne Berührung – mitten im Film. */
  async function stayAwake(): Promise<void> {
    try {
      const next = (await navigator.wakeLock?.request('screen')) ?? null;
      if (closed || view.stage === 'pages') void next?.release();
      else awake = next;
    } catch {
      // kennt das Gerät nicht oder erlaubt es gerade nicht (Stromsparmodus)
    }
  }
  function maySleep(): void {
    void awake?.release().catch(() => {});
    awake = null;
  }

  /** Baut den Film auf dem Canvas auf, das gerade da ist. Wirft, wenn es nicht geht oder nichts mehr vorangeht. */
  async function open(): Promise<Film> {
    const canvas = options.canvas();
    if (!canvas) throw new Error('kein Canvas');
    let progress = performance.now();
    let watch: ReturnType<typeof setInterval> | undefined;
    const stalled = new Promise<never>((_, reject) => {
      watch = setInterval(() => {
        if (performance.now() - progress > STALL_MS) reject(new Error('Film lädt nicht weiter'));
      }, 250);
    });
    let abandoned = false;
    const opening = (async () => {
      module ??= await options.load();
      return module.createFilm(canvas, { onStep: () => void (progress = performance.now()), keep: __TEST_HOOKS__ });
    })();
    // Kommt der Film doch noch, nachdem niemand mehr auf ihn wartet, gibt er gleich wieder alles frei.
    void opening.then((late) => abandoned && late.dispose(), () => {});
    try {
      const next = await Promise.race([opening, stalled]);
      listen(canvas);
      size = { width: 0, height: 0 };
      return next;
    } catch (error) {
      abandoned = true;
      throw error;
    } finally {
      clearInterval(watch);
    }
  }

  function listen(canvas: HTMLCanvasElement): void {
    unlisten();
    const onLost = (event: Event) => {
      event.preventDefault();
      void recover(canvas);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    unlisten = () => canvas.removeEventListener('webglcontextlost', onLost);
  }

  function fit(): void {
    if (!film) return;
    size = { width: window.innerWidth, height: window.innerHeight };
    film.resize(size.width, size.height, quality.sharpness);
    view.titleScale = film.titleScale();
  }
  const fits = () => size.width === window.innerWidth && size.height === window.innerHeight;

  /** Ein Bild zur jetzigen Zeit, mit seinen Texten. */
  function draw(): void {
    if (!film) return;
    if (!fits()) fit();
    film.renderAt(playback.time, playback.wait);
    const captions = captionsAt(script, playback.time);
    if (captions.join() !== view.captions.join()) view.captions = captions;
    options.paint(playback.time);
  }

  function run(now: number): void {
    if (closed || view.stage !== 'film') return;
    request = requestAnimationFrame(run);
    const gap = clock.tick(now);
    if (gap === null) return;
    try {
      const started = performance.now();
      const before = playback.time;
      playback.step(gap, view.holding);
      draw();
      const { open: gateOpen, fill } = playback.gate;
      if (gateOpen !== view.gate.open || fill !== view.gate.fill) view.gate = { open: gateOpen, fill };
      for (const loop of LOOPS) audio?.ambience.level(loop, levelAt(script.loops[loop], playback.time));
      for (const cue of cuesBetween(script, before, playback.time)) audio?.ambience.play(cue);
      if (playback.ended && !view.ended) {
        view.ended = true;
        maySleep();
        void setTry(false).then(() => saveReport(true));
      }
      if (view.ended) {
        afterglow += gap / 1000;
        if (afterglow > AFTERGLOW_S) cancelAnimationFrame(request);
        return;
      }
      const waited = still;
      still = gateOpen && !view.holding ? still + gap / 1000 : 0;
      if (waited < DOZE_S && still >= DOZE_S) maySleep();
      else if (waited >= DOZE_S && still === 0) void stayAwake();
      // Langes Warten sagt nichts darüber, wie flüssig der Film läuft.
      if (still < DOZE_S) meter.add(gap, performance.now() - started, shotAt(module?.SHOTS ?? [], playback.time));
      // Eine neue Schärfe leert das Canvas: erst das nächste Bild stellt sie ein, unmittelbar bevor es gezeichnet wird.
      if (gap > 0 && quality.add(gap)) size = { width: 0, height: 0 };
    } catch (error) {
      giveUp(error);
    }
  }

  /** Der Film steht bereit: weiterlaufen – oder stehen bleiben, wenn die App inzwischen nicht mehr zu sehen ist. */
  function settle(wasPaused: boolean): void {
    if (!wasPaused && document.visibilityState !== 'hidden') return roll();
    view.stage = 'paused';
    void setTry(false);
    draw();
  }

  function roll(): void {
    still = 0;
    clock.pause();
    quality.reset();
    cancelAnimationFrame(request);
    view.stage = 'film';
    request = requestAnimationFrame(run);
  }

  /** Es geht nicht (weiter): die Texte ohne Bilder, ab der Stelle, an der der Film stand. */
  function giveUp(error: unknown): void {
    console.error(error);
    dropFilm();
    if (closed) return;
    void setTry(false);
    showPages(false, view.stage === 'pages' ? view.page : pageAt(script, playback.time));
  }

  function dropFilm(): void {
    cancelAnimationFrame(request);
    unlisten();
    unlisten = () => {};
    try {
      film?.dispose();
    } catch (error) {
      console.error(error);
    }
    film = null;
  }

  /** iOS hat der App die Grafik weggenommen: auf die Rückgabe warten, sonst einmal ein neues Canvas, sonst Standbilder. */
  async function recover(canvas: HTMLCanvasElement): Promise<void> {
    cancelAnimationFrame(request);
    unlisten();
    film = null;
    lost += 1;
    const { stage } = view;
    if (closed || stage === 'card') return;
    if (lost > 2) return giveUp(new Error('Grafik wiederholt verloren'));
    if (stage !== 'pages') view.stage = 'loading';
    try {
      const back = await Promise.race([new Promise<true>((resolve) => canvas.addEventListener('webglcontextrestored', () => resolve(true), { once: true })), sleep(RESTORE_MS)]);
      if (closed) return;
      if (!back) {
        // Safari hält den Speicher eines alten Canvas fest, bis es leer ist.
        canvas.width = canvas.height = 0;
        view.canvasKey += 1;
        await tick();
      }
      film = await open();
      if (closed) return dropFilm();
      if (stage === 'pages') return drawPage(null);
      settle(stage === 'paused');
    } catch (error) {
      giveUp(error);
    }
  }

  function showPages(pictures: boolean, page: number): void {
    view.stage = 'pages';
    view.pictures = pictures;
    view.page = page;
    view.captions = [...script.pages[page]!.captions];
    maySleep();
    if (pictures) drawPage(null);
    for (const loop of LOOPS) audio?.ambience.level(loop, levelAt(script.loops[loop], script.pages[page]!.still));
  }

  /** Zeichnet die Seite; aus `from` blendet sie weich über. */
  function drawPage(from: number | null): void {
    const { still } = script.pages[view.page]!;
    cancelAnimationFrame(request);
    let begin: number | null = null;
    const blend = (now: number) => {
      if (closed || !film || view.stage !== 'pages') return;
      begin ??= now;
      const u = from === null ? 1 : Math.min(1, (now - begin) / DISSOLVE_MS);
      try {
        if (!fits()) fit();
        film.renderStill(still, from, u);
      } catch (error) {
        return giveUp(error);
      }
      if (u < 1) request = requestAnimationFrame(blend);
    };
    request = requestAnimationFrame(blend);
  }

  function onVisibility(): void {
    if (closed) return;
    if (document.visibilityState === 'hidden') {
      if (view.stage !== 'film') return;
      cancelAnimationFrame(request);
      clock.pause();
      view.holding = false;
      view.stage = 'paused';
      if (!view.ended) breaks += 1;
      maySleep();
      // Beendet iOS die App jetzt im Hintergrund, ist das kein Absturz im Film.
      void setTry(false);
      return;
    }
    try {
      if (view.stage === 'paused') draw();
      else if (view.stage === 'pages' && view.pictures) drawPage(null);
    } catch (error) {
      giveUp(error);
    }
  }
  function onResize(): void {
    if (view.stage === 'pages' && view.pictures) drawPage(null);
    else if (view.stage === 'paused') onVisibility();
  }
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onResize);

  const player = {
    view,
    /** Wer weniger Bewegung wünscht, bekommt Standbilder. */
    calm: reducedMotion(),

    /** Aus dem Tipp auf der Titelkarte. `still`: ruhige Fassung ohne Bilder, nach einem Absturz der sichere Weg. */
    async watch(still = false): Promise<void> {
      if (view.stage !== 'card') return;
      options.onStart();
      view.stage = 'loading';
      audio = startFilmAudio(script.music);
      if (still) return showPages(false, 0);
      full = !player.calm;
      if (full) void stayAwake();
      // Erst der Merker, dann die Grafik: Beendet iOS die App hier, beginnt der nächste Versuch nicht wieder genauso.
      await setTry(true);
      try {
        film = await open();
        if (closed) return dropFilm();
        if (!full) {
          await setTry(false);
          return showPages(true, 0);
        }
        settle(false);
      } catch (error) {
        giveUp(error);
      }
    },

    /** Nach einem App-Wechsel; der Tipp bringt auch den Ton zurück. */
    resume(): void {
      if (view.stage !== 'paused') return;
      if (!view.ended) {
        void setTry(true);
        void stayAwake();
      }
      if (film) roll();
      else giveUp(new Error('Grafik nach dem App-Wechsel verloren'));
    },

    next(): void {
      if (view.stage !== 'pages') return;
      if (view.page === script.pages.length - 1) return player.close();
      const from = script.pages[view.page]!.still;
      view.page += 1;
      view.captions = [...script.pages[view.page]!.captions];
      if (view.pictures) drawPage(from);
      for (const loop of LOOPS) audio?.ambience.level(loop, levelAt(script.loops[loop], script.pages[view.page]!.still));
    },

    passGate: () => playback.passGate(),

    /** Schluss, von jeder Stelle aus. */
    close(): void {
      if (closed) return;
      closed = true;
      const how = view.stage === 'card' ? 'later' : 'seen';
      dropFilm();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      audio?.end();
      maySleep();
      if (!view.ended && full) void setTry(false).then(() => saveReport(false));
      else void setTry(false);
      options.onClose(how);
    },
  };

  // Nur im Test-Build (vite.config.ts): springt zu einer Zeit und zeichnet sie; damit lassen sich Bilder prüfen.
  if (__TEST_HOOKS__) {
    (window as unknown as { film?: unknown }).film = {
      seconds: script.seconds,
      shots: () => module?.SHOTS ?? [],
      gl: () => film?.gl ?? null,
      time: () => playback.time,
      /** Hält den Lauf an und zeichnet die Zeit t. */
      seek(time: number) {
        cancelAnimationFrame(request);
        playback = createPlayback(script.seconds, script.gate ?? null, time);
        draw();
      },
      /** Lässt den Film ab der Zeit t weiterlaufen. */
      runFrom(time: number) {
        playback = createPlayback(script.seconds, script.gate ?? null, time);
        roll();
      },
      /** Nimmt dem Film die Grafik weg; mit `back` bekommt er sie gleich wieder, sonst nie. */
      loseContext(back: boolean) {
        const extension = film?.gl.getExtension('WEBGL_lose_context');
        extension?.loseContext();
        if (back) setTimeout(() => extension?.restoreContext(), 200);
      },
    };
  }
  return player;
}

export type Player = ReturnType<typeof createPlayer>;

/** Öffnet einen Film über der App. */
export function playFilm(id: string): void {
  ui.film = id;
}

// Nur im Test-Build: So öffnen die Tests des Abspielers einen Film, ohne erst eine Reise bis zu seiner Stelle zu spielen.
if (__TEST_HOOKS__) (window as unknown as { playFilm?: unknown }).playFilm = playFilm;
