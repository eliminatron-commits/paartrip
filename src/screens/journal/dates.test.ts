import { describe, expect, it } from 'vitest';
import { dayParts, spanLabel } from './dates.ts';

describe('spanLabel', () => {
  it('ein Tag steht ohne Spanne', () => {
    expect(spanLabel('2026-03-12T10:00:00Z', '2026-03-12T18:00:00Z')).toBe('12 Mar');
  });

  it('im selben Monat steht der Monat nur einmal', () => {
    expect(spanLabel('2026-03-12T10:00:00Z', '2026-03-16T10:00:00Z')).toBe('12–16 Mar');
  });

  it('über einen Monat hinweg stehen beide', () => {
    expect(spanLabel('2026-02-28T10:00:00Z', '2026-03-03T10:00:00Z')).toBe('28 Feb – 3 Mar');
  });

  it('der Kalendertag zählt in Berlin: kurz nach Mitternacht gehört schon zum nächsten Tag', () => {
    expect(dayParts('2026-03-12T23:30:00Z').day).toBe(13);
  });
});
