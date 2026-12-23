// Drehbuch von „Casting off“: was wann zu lesen und zu hören ist und wo die Geste liegt. Es gehört wie alle Inhalte nach
// content/ und zieht mit Kapitel 3 dorthin um; für den Versuch auf dem iPhone steht es hier.
import type { FilmScript } from '../film.ts';

export const SCRIPT: FilmScript = {
  title: 'Casting off',
  seconds: 64.8,
  captions: [
    { kind: 'say', lines: ['The bus goes home by freighter.'], from: 3.1, to: 6.7 },
    { kind: 'say', lines: ['It has the window seat.'], from: 7.7, to: 10.6 },
    { kind: 'say', lines: ['The boat is small, second-hand', 'and completely empty.'], from: 12.5, to: 16 },
    { kind: 'say', lines: ['Almost.'], from: 16.5, to: 19 },
    { kind: 'say', lines: ['Two holes, two patches.', 'She’ll do.'], from: 22.3, to: 25.4 },
    { kind: 'say', lines: ['The woman calls something.', 'The wind takes the first half.'], from: 25.9, to: 29.7 },
    { kind: 'say', lines: ['‘… all the way out!’'], from: 30.1, to: 32.7 },
    { kind: 'say', lines: ['You take it as sailing advice.'], from: 34.9, to: 37.9 },
    { kind: 'say', lines: ['Just passing through.'], from: 41.3, to: 44.1 },
    { kind: 'say', lines: ['Fourteen thousand miles.', 'No hurry.'], from: 50.7, to: 54.5 },
    { kind: 'title', lines: ['The Long', 'Way Home'], from: 60.1, to: 999 },
    { kind: 'sub', lines: ['Về nhà mình'], from: 61.3, to: 999 },
  ],
  pages: [
    { still: 5.2, captions: [0], until: 7.3 },
    { still: 9.6, captions: [1], until: 11.7 },
    { still: 14.2, captions: [2], until: 16.2 },
    { still: 16.5, captions: [3], until: 20.5 },
    { still: 25.7, captions: [4], until: 25.6 },
    { still: 27.6, captions: [5, 6, 7], until: 39 },
    { still: 38, captions: [8], until: 45 },
    { still: 45.9, captions: [9], until: 56 },
    { still: 60.4, captions: [10, 11], until: 999 },
  ],
  // Bei 19,45 s steht die Kamera still: Die Leine ist gefallen, das Segel liegt noch auf dem Baum. Bei 22,9 s ist es fast oben.
  gate: { from: 19.45, to: 22.9, label: 'Hold to raise the sail', patience: 4 },
  music: { track: 'night', level: 0.6 },
  loops: {
    waves: [[0, 0], [2, 0.4], [11, 0.4], [14, 0.6], [22, 0.6], [26, 0.9], [33, 0.8], [40, 0.45], [54, 0.5], [60, 0.3]],
    wind: [[0, 0.1], [20, 0.1], [24, 0.4], [26, 0.9], [32, 0.7], [38, 0.25], [54, 0.3], [60, 0.15]],
  },
  cues: [
    { at: 1.8, cue: 'bell' },
    { at: 13.6, cue: 'wood' },
    { at: 17.8, cue: 'rope' },
    { at: 18.37, cue: 'splash' },
    { at: 20.9, cue: 'sail' },
    { at: 22.1, cue: 'sail' },
    { at: 24.8, cue: 'sail' },
    { at: 26.6, cue: 'wood' },
    { at: 39.3, cue: 'wings' },
    { at: 40.35, cue: 'wood' },
    { at: 44.1, cue: 'wings' },
    { at: 60.2, cue: 'bell' },
  ],
};
