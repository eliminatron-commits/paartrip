// Die Filme der App. Das Bild jedes Films (src/film/<id>/film.js samt Shadern) ist ein eigener Teil des Bündels: Er wird erst
// beim Abspielen geladen, liegt aber wie alles andere im Precache.
import type { FilmModule, FilmScript } from './film.ts';
import { SCRIPT as CASTING_OFF } from './casting-off/script.ts';

export const FILMS: Record<string, { script: FilmScript; load: () => Promise<FilmModule> }> = {
  'casting-off': { script: CASTING_OFF, load: () => import('./casting-off/film.js') },
};
