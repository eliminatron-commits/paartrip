// Fingerabdruck der Inhalte eines Kapitels: je Aufgabe, Stück, Raum, Szene … eine kurze Prüfsumme. Damit belegt
// shared/frozen-chapters.test.ts, dass Kapitel, die das Paar schon gespielt hat, bleiben, wie sie sind. Nur für Tests.
import { createHash } from 'node:crypto';

/** JSON mit sortierten Schlüsseln und einheitlichen Zeilenenden: Gleiche Inhalte ergeben auf jedem Rechner denselben Text. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (typeof inner === 'string') return inner.replace(/\r\n/g, '\n');
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) return inner;
    return Object.fromEntries(Object.entries(inner).sort(([x], [y]) => (x < y ? -1 : 1)));
  });
}

const digest = (value: unknown): string => createHash('sha256').update(canonical(value)).digest('hex').slice(0, 16);

const hasId = (value: unknown): value is { id: string } => typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'string';

/**
 * Prüfsummen eines Kapitels: "1/tasks/knowme-beach" → Prüfsumme. Listen mit ids zerfallen in ihre Einträge (dazu ihre
 * Reihenfolge), alles andere zählt je Feld als Ganzes. So nennt ein Vergleich gleich, was sich geändert hat.
 */
export function fingerprint(chapter: { number: number } & object): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [field, value] of Object.entries(chapter)) {
    const key = `${chapter.number}/${field}`;
    if (Array.isArray(value) && value.length > 0 && value.every(hasId)) {
      for (const item of value) result[`${key}/${item.id}`] = digest(item);
      result[`${key} (Reihenfolge)`] = digest(value.map((item: { id: string }) => item.id));
    } else result[key] = digest(value);
  }
  return result;
}
