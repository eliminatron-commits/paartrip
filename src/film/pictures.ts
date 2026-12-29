// Die Bilder der Filme: `picture` im Drehbuch (content/chapter-N/films/) nennt den Ordner. Jedes Bild (film.js samt Shadern) ist
// ein eigener Teil des Bündels: Er wird erst beim Abspielen geladen, liegt aber wie alles andere im Precache.
import type { FilmModule } from './film.ts';

export const PICTURES: Record<string, () => Promise<FilmModule>> = {
  'casting-off': () => import('./casting-off/film.js'),
};
