// Der eine Ton-Player und der eine Musik-Player der App. Ob sie spielen, entscheiden die Einstellungen
// "sound" und "music" dieses Geräts.
import { createAmbience, type Ambience } from './ambience.ts';
import { initMusic, trackFor, type MusicPlayer, type Track } from './music.ts';
import { session } from './session.svelte.ts';
import { initSound, type SoundName, type SoundPlayer } from './sound.ts';

let player: SoundPlayer | null = null;
let music: MusicPlayer | null = null;
let screen = 'home';
/** Solange ein Film läuft, bestimmt er das Lied – auch über 19 Uhr und einen Bildschirmwechsel darunter hinweg. */
let filmTrack: Track | null = null;

const setTrack = (): void => music?.setTrack(filmTrack ?? trackFor(screen, new Date().getHours()));

export function startSound(): void {
  player = initSound(() => session.settings.sound);
  music = initMusic({
    enabled: () => session.settings.music,
    url: (track) => `${import.meta.env.BASE_URL}music/${track}.m4a`,
  });
  // Um 19 und um 6 Uhr wechselt das Lied auch, wenn die App offen bleibt.
  setInterval(setTrack, 60_000);
}

/** Aus einem Tippen aufrufen – der Klang gehört zur Geste, nicht zur späteren Antwort des Servers. */
export function playSound(name: SoundName): void {
  player?.play(name);
}

/** Der sichtbare Bildschirm bestimmt das Lied (bei den Aufgaben ein anderes als im Haus). */
export function setMusicScreen(name: string): void {
  screen = name;
  setTrack();
}

/** Nach dem Umschalten von "Music" in den Einstellungen. */
export function refreshMusic(): void {
  music?.refresh();
}

/** Ton eines Films: sein Lied, leiser als sonst, und seine Geräusche. `end` stellt alles zurück. */
export function startFilmAudio({ track, level }: { track: Track; level: number }): { ambience: Ambience; end(): void } {
  filmTrack = track;
  setTrack();
  music?.setLevel(level);
  // Im Browser ist der Kontext des Ton-Players immer ein echter AudioContext.
  const ambience = createAmbience(() => (player?.context() as BaseAudioContext | null | undefined) ?? null);
  return {
    ambience,
    end() {
      ambience.stop();
      filmTrack = null;
      setTrack();
      music?.setLevel(1);
    },
  };
}
