// Was der Abspieler vom Film kennt. Gemalt wird in film.js und den Zeichnungen daneben: dichtes JavaScript aus dem Probefilm,
// das der Typecheck nicht liest. Alles, was entscheidet und zählt, steht in TypeScript (film.ts, playback.ts, quality.ts).
import type { FilmModule } from '../film.ts';

export const DURATION: FilmModule['DURATION'];
export const SHOTS: FilmModule['SHOTS'];
export const createFilm: FilmModule['createFilm'];
