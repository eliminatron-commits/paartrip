// Wann ein Film kommt und wo er danach liegt – abgeleitet aus Sicht und Inhalten. Reine Funktionen ohne Svelte, damit Vitest
// sie prüfen kann. Stand, Sicht, Aktionen und Worker wissen nichts von Filmen; was gezeigt wurde, merkt sich nur das Gerät.
import { type Chapter, type Content, type FilmScript, isTrip, type TripChapter } from '../../shared/content-schema.ts';
import type { Action } from '../../shared/actions.ts';
import type { HouseView } from '../../shared/model.ts';
import { unseenMilestone } from '../lib/house.ts';
import { arrivedCount, currentLeg, type Leg, type TripRecord } from '../lib/trip.ts';

/** Merker für einen Film: je Haus – ein neues Haus auf demselben Gerät beginnt von vorn. Film-ids gelten über alle Kapitel. */
export const filmKey = (view: Pick<HouseView, 'houseId'>, id: string): string => `${view.houseId}:${id}`;

export function findFilm(content: Pick<Content, 'chapters'>, id: string): { chapter: Chapter; film: FilmScript } | null {
  for (const chapter of content.chapters) {
    const film = chapter.films?.find((f) => f.id === id);
    if (film) return { chapter, film };
  }
  return null;
}

const ORDER = { opening: 0, arrive: 1, milestone: 2 } as const;

/**
 * Die Filme eines Halts, die das Paar schon erreicht hat, in der Reihenfolge, in der sie kommen. Es zählt der erreichte Stand, nie
 * der Merker eines Geräts: Auch ein übersprungener ist da, und einer vom anderen Telefon. Was noch kommt, fehlt.
 */
export function filmsAt(record: TripRecord, chapter: TripChapter, leg: Leg): FilmScript[] {
  if (leg.index >= arrivedCount(record, chapter)) return [];
  const reached = ({ when }: FilmScript): boolean => {
    if (when.at === 'opening') return leg.index === 0;
    if (when.at === 'arrive') return when.stop === leg.stop.id;
    return when.milestone === leg.last && record.milestones.some((m) => m.at === when.milestone);
  };
  return (chapter.films ?? []).filter(reached).sort((x, y) => ORDER[x.when.at] - ORDER[y.when.at]);
}

/** Der Halt, an dem das Paar gerade ist, mit seinen erreichten Filmen; keine, wenn dieses Kapitel nicht das laufende ist. */
function here(view: HouseView, chapter: Chapter): { films: FilmScript[]; left: boolean } {
  const leg = isTrip(chapter) && chapter.number === view.chapter ? currentLeg(view, chapter) : null;
  // Mit der letzten Aufgabe eines Halts nimmt das Paar Abschied; der nächste beginnt erst mit seiner ersten.
  return leg && isTrip(chapter) ? { films: filmsAt(view, chapter, leg), left: view.done.length >= leg.last } : { films: [], left: false };
}

/**
 * Der Film, der jetzt von selbst an der Reihe ist, sonst null. `shown`: Filme, deren Titelkarte dieses Gerät schon beantwortet hat.
 * Ist eine Meilenstein-Szene noch zu sehen, kommt höchstens der Film davor. Aufbruch und Ankunft kommen nur, bis der Meilenstein
 * dieses Halts erreicht ist: Nach dem Abschied käme keiner mehr an, und wer sein Gerät neu verbindet, bricht nicht noch einmal auf.
 */
export function filmDue(view: HouseView, chapter: Chapter, shown: readonly string[], queued: Action[]): FilmScript | null {
  if (chapter.number !== view.chapter) return null;
  const unseen = unseenMilestone(view, queued);
  const { films, left } = here(view, chapter);
  const candidates = unseen
    ? // Nicht nur am heutigen Halt: Die Szene kann noch ausstehen, wenn der andere schon weitergespielt hat.
      (chapter.films ?? []).filter(({ when }) => when.at === 'milestone' && when.milestone === unseen.at)
    : films.filter(({ when }) => when.at !== 'milestone' && !left);
  return candidates.find(({ id }) => !shown.includes(filmKey(view, id))) ?? null;
}

/**
 * Der Film, den Home als stillen Knopf anbietet: der erste an diesem Halt, den dieses Gerät weder zu Ende gesehen noch
 * übersprungen hat (`seen`). Ist das Paar weitergezogen, liegt er nur noch im Reisetagebuch – kein Zähler, keine Mahnung.
 */
export function filmOffer(view: HouseView, chapter: Chapter, seen: readonly string[]): FilmScript | null {
  return here(view, chapter).films.find(({ id }) => !seen.includes(filmKey(view, id))) ?? null;
}
