import { describe, expect, it } from 'vitest';
import type { Gate } from './film.ts';
import { createFrameClock, createPlayback, MAX_GAP_MS } from './playback.ts';

const GATE: Gate = { from: 5, to: 8, label: 'Hold', patience: 4 };

/** Lässt den Film laufen, bis `until` gilt; liefert die vergangene Zeit in Sekunden. */
function run(playback: ReturnType<typeof createPlayback>, hz: number, holding: boolean | ((time: number) => boolean), until: () => boolean): number {
  const gap = 1000 / hz;
  let frames = 0;
  while (!until()) {
    if (++frames > 100_000) throw new Error('der Film kommt nicht voran');
    playback.step(gap, typeof holding === 'function' ? holding(playback.time) : holding);
  }
  return (frames * gap) / 1000;
}

describe('Uhr der Bilder', () => {
  it('das erste Bild und das erste nach einer Pause haben keinen Abstand', () => {
    const clock = createFrameClock();
    expect(clock.tick(1000)).toBe(0);
    expect(clock.tick(1016)).toBe(16);
    clock.pause();
    expect(clock.tick(90_000)).toBe(0);
  });

  it('bei 120 Bildern je Sekunde wird jedes zweite ausgelassen, und keine Zeit geht verloren', () => {
    const clock = createFrameClock();
    let shown = 0;
    let total = 0;
    for (let i = 0; i <= 120; i += 1) {
      const gap = clock.tick((i * 1000) / 120);
      if (gap === null) continue;
      shown += 1;
      total += gap;
    }
    expect(shown).toBe(61);
    expect(total).toBeCloseTo(1000, 6);
  });
});

describe('Ablauf eines Films', () => {
  it.each([30, 60])('ohne Geste dauert er bei %i Bildern je Sekunde gleich lang', (hz) => {
    const playback = createPlayback(20, null);
    expect(run(playback, hz, false, () => playback.ended)).toBeCloseTo(20, 1);
    expect(playback.time).toBe(20);
    expect(playback.wait).toBeCloseTo(0, 6);
  });

  it('ein langer Aussetzer verzögert ihn, statt etwas zu überspringen', () => {
    const playback = createPlayback(20, null);
    playback.step(5000, false);
    expect(playback.time).toBeCloseTo(MAX_GAP_MS / 1000, 6);
  });

  it.each([30, 60])('an der Geste steht die Handlung genau dort, das Meer läuft weiter (%i Bilder je Sekunde)', (hz) => {
    const playback = createPlayback(20, GATE);
    run(playback, hz, false, () => playback.time >= GATE.from);
    expect(playback.time).toBe(GATE.from);
    expect(playback.gate).toEqual({ open: true, fill: 0 });
    const sea = playback.time + playback.wait;
    for (let i = 0; i < hz; i += 1) playback.step(1000 / hz, false);
    expect(playback.time).toBe(GATE.from);
    expect(playback.time + playback.wait - sea).toBeCloseTo(1, 6);
  });

  it('halten füllt sie, loslassen lässt sie stehen', () => {
    const playback = createPlayback(20, GATE);
    run(playback, 60, false, () => playback.time >= GATE.from);
    run(playback, 60, true, () => playback.gate.fill > 0.4);
    for (let i = 0; i < 60; i += 1) playback.step(1000 / 60, false);
    const { fill } = playback.gate;
    expect(fill).toBeGreaterThan(0.4);
    expect(fill).toBeLessThan(0.5);
    for (let i = 0; i < 60; i += 1) playback.step(1000 / 60, false);
    expect(playback.gate).toEqual({ open: true, fill });
    run(playback, 60, true, () => !playback.gate.open);
    expect(playback.gate.fill).toBe(1);
  });

  it('wer schon vorher hält, wartet nicht', () => {
    const playback = createPlayback(20, GATE);
    expect(run(playback, 60, true, () => playback.ended)).toBeCloseTo(20, 1);
    expect(playback.wait).toBeCloseTo(0, 6);
  });

  it('ohne Berührung geht es nach der Geduld von selbst weiter – auch nach kurzem Antippen', () => {
    const untouched = createPlayback(20, GATE);
    expect(run(untouched, 60, false, () => untouched.ended)).toBeCloseTo(20 + GATE.patience, 0);
    const tapped = createPlayback(20, GATE);
    expect(run(tapped, 60, (time) => time === GATE.from, () => tapped.ended)).toBeLessThan(20 + 2 * GATE.patience);
  });

  it('eine Vorlesehilfe erledigt die Geste mit einem Klick', () => {
    const playback = createPlayback(20, GATE);
    run(playback, 60, false, () => playback.time >= GATE.from);
    playback.passGate();
    expect(playback.gate.open).toBe(false);
    expect(run(playback, 60, false, () => playback.ended)).toBeCloseTo(15, 0);
  });

  it('nach dem Ende bleibt die Handlung stehen, das Schlussbild lebt weiter', () => {
    const playback = createPlayback(20, null, 19.99);
    for (let i = 0; i < 120; i += 1) playback.step(1000 / 60, false);
    expect(playback.time).toBe(20);
    expect(playback.wait).toBeCloseTo(2 - 0.01, 2);
  });
});
