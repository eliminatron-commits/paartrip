import { describe, expect, it } from 'vitest';
import { createAmbience } from './ambience.ts';

/** Zählt, was angelegt wird; jeder Knoten nimmt jeden Aufruf an. */
function fakeContext() {
  const made: string[] = [];
  const targets: number[] = [];
  let stopped = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime: (value: number) => void targets.push(value) });
  const node = (kind: string) => {
    made.push(kind);
    return { gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (next: unknown) => next, disconnect() {}, start() {}, stop: () => void (stopped += 1) };
  };
  const ctx = {
    currentTime: 1,
    sampleRate: 100,
    destination: {},
    createGain: () => node('gain'),
    createOscillator: () => node('oscillator'),
    createBiquadFilter: () => node('filter'),
    createBufferSource: () => node('source'),
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  } as unknown as BaseAudioContext;
  return { ctx, made, targets, stopped: () => stopped };
}

describe('Geräusche eines Films', () => {
  it('ohne laufenden Kontext (Ton aus, noch keine Geste) entsteht nichts, und nichts wirft', () => {
    const ambience = createAmbience(() => null);
    ambience.level('waves', 1);
    ambience.play('splash');
    ambience.stop();
  });

  it('die Klangkette entsteht einmal; kleine Änderungen lösen keinen Aufruf aus', () => {
    const { ctx, made, targets } = fakeContext();
    const ambience = createAmbience(() => ctx);
    ambience.level('waves', 0.5);
    const built = made.length;
    for (let i = 0; i < 50; i += 1) ambience.level('waves', 0.5 + i * 0.0001);
    ambience.level('waves', 0.8);
    expect(made.length).toBe(built);
    expect(targets).toEqual([0.5, 0.8]);
  });

  it('nach einem App-Wechsel gibt es einen neuen Kontext: Die Geräusche entstehen darin von selbst neu, gleich laut', () => {
    const first = fakeContext();
    const second = fakeContext();
    let ctx: BaseAudioContext | null = first.ctx;
    const ambience = createAmbience(() => ctx);
    ambience.level('waves', 0.5);
    ctx = null;
    ambience.level('waves', 0.5);
    ctx = second.ctx;
    ambience.level('waves', 0.5);
    expect(second.targets).toEqual([0.5]);
    expect(second.made.length).toBe(first.made.length);
  });

  it('am Ende hört jede laufende Quelle auf', () => {
    const { ctx, made, stopped } = fakeContext();
    const ambience = createAmbience(() => ctx);
    ambience.level('wind', 0.5);
    ambience.stop();
    expect(stopped()).toBe(made.filter((kind) => kind === 'source' || kind === 'oscillator').length);
  });

  it('ein Kontext, der nichts kann, stört den Film nicht', () => {
    const ambience = createAmbience(() => ({}) as BaseAudioContext);
    ambience.level('waves', 1);
    ambience.play('bell');
    ambience.stop();
  });
});
