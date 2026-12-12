// Die Kapitel des Test-Builds (generated-next/, Projekt "webkit-chapters"): die echten Kapitel aus content/ und dahinter
// die Testkapitel aus scripts/test-chapter.ts. Ihre Nummern hängen davon ab, wie viele Kapitel es wirklich gibt – deshalb
// sucht jeder Test sein Kapitel über das Präfix seiner Aufgaben-ids, nie über Index oder Nummer.
import { readFileSync } from 'node:fs';
import type { Chapter, Content, TripChapter } from '../shared/content-schema.ts';
import { isTrip } from '../shared/content-schema.ts';
import { EPILOGUE_PREFIX, TEST_PREFIX, TRIP_PREFIX } from '../scripts/test-chapter.ts';

export interface TestChapters {
  /** Die echten Kapitel in Spielreihenfolge. */
  real: Chapter[];
  /** Kapitel nach den echten: ein Haus mit den neuen Frageformaten, Foto und Notiz (Präfix t2-). */
  house: Chapter;
  /** Die Test-Reise "Test Trip" mit Bus, Karten und Halten der echten Reise, aber kurzen Halten (Präfix t3-). */
  trip: TripChapter;
  /** Das winzige Haus nach der Reise (Präfix t4-). */
  epilogue: Chapter;
}

let cached: TestChapters | null = null;

/** Gehören alle Aufgaben des Kapitels zu diesem Testkapitel? */
const has = (chapter: Chapter, prefix: string): boolean => chapter.taskOrder.length > 0 && chapter.taskOrder.every((id) => id.startsWith(prefix));

/** Liest den Test-Build einmal; wirft, wenn ein Testkapitel fehlt (dann wurde `npm run content:next` nicht ausgeführt). */
export function testChapters(): TestChapters {
  if (cached) return cached;
  const content = JSON.parse(readFileSync('generated-next/content.json', 'utf8')) as Content;
  const prefixes = [TEST_PREFIX, TRIP_PREFIX, EPILOGUE_PREFIX];
  const real = content.chapters.filter((chapter) => !prefixes.some((prefix) => has(chapter, prefix)));
  const house = content.chapters.find((chapter) => has(chapter, TEST_PREFIX));
  const trip = content.chapters.find((chapter) => has(chapter, TRIP_PREFIX));
  const epilogue = content.chapters.find((chapter) => has(chapter, EPILOGUE_PREFIX));
  if (!house || !trip || !isTrip(trip) || !epilogue) throw new Error('Der Test-Build hat nicht alle Testkapitel (npm run content:next)');
  if (real.length === 0) throw new Error('Der Test-Build hat kein echtes Kapitel');
  cached = { real, house, trip, epilogue };
  return cached;
}

/** Wie viele echte Kapitel vor den Testkapiteln liegen. */
export const realChapterCount = (): number => testChapters().real.length;
