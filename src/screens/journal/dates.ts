// Tage im Tagebuch: Kalendertage in der Zeitzone der Tagesregel (Europe/Berlin), englisch und kurz.
import type { IsoTime } from '../../../shared/model.ts';
import { dayKey } from '../../../shared/time.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Tag und Monat eines Zeitpunkts: { day: 12, month: 'Mar', key: '2026-03' }. */
export function dayParts(time: IsoTime): { day: number; month: string; key: string } {
  const [year = '', month = '1', day = '1'] = dayKey(time).split('-');
  return { day: Number(day), month: MONTHS[Number(month) - 1] ?? '', key: `${year}-${month}` };
}

/** "12 Mar" an einem Tag, "12–16 Mar" im selben Monat, "28 Feb – 3 Mar" über einen Monat hinweg. */
export function spanLabel(from: IsoTime, to: IsoTime): string {
  const a = dayParts(from);
  const b = dayParts(to);
  if (a.key === b.key) return a.day === b.day ? `${a.day} ${a.month}` : `${a.day}–${b.day} ${a.month}`;
  return `${a.day} ${a.month} – ${b.day} ${b.month}`;
}
