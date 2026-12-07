// Die reine Rechnung der Foto-Vorbereitung: Größe, Kodier-Leiter, base64. Das Zeichnen auf eine Canvas braucht den
// Browser und läuft im Ablauftest (e2e), nicht hier.
import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../shared/limits.ts';
import { TEST_JPEG } from '../../shared/autoplay.ts';
import { base64Bytes, looksLikeJpeg, PHOTO_MAX_SIDE, PHOTO_TARGET_BYTES } from '../../shared/share.ts';
import { base64ToBytes, bytesToBase64, ENCODE_STEPS, encodeWithin, type EncodeStep, fitWithin, PhotoError } from './photo.ts';

describe('fitWithin', () => {
  const sizes: [number, number][] = [
    [4032, 3024],
    [3024, 4032],
    [5000, 5000],
    [1601, 900],
    [2000, 1],
    [1, 9000],
    [12000, 7],
  ];

  it('die längste Seite überschreitet das Maximum nie, das Seitenverhältnis bleibt, alles sind ganze Zahlen ab 1', () => {
    for (const [w, h] of sizes) {
      const fit = fitWithin(w, h, PHOTO_MAX_SIDE);
      expect(Math.max(fit.width, fit.height)).toBeLessThanOrEqual(PHOTO_MAX_SIDE);
      expect(Number.isInteger(fit.width) && Number.isInteger(fit.height)).toBe(true);
      expect(fit.width).toBeGreaterThanOrEqual(1);
      expect(fit.height).toBeGreaterThanOrEqual(1);
      // Rundung auf ganze Pixel: Abweichung höchstens ein Pixel auf der kürzeren Seite.
      const [long, short] = w >= h ? [w, h] : [h, w];
      const [fitLong, fitShort] = fit.width >= fit.height ? [fit.width, fit.height] : [fit.height, fit.width];
      expect(Math.abs(fitShort - (short * fitLong) / long)).toBeLessThanOrEqual(1);
    }
  });

  it('ein hohes Bild wird auf die Höhe, ein breites auf die Breite begrenzt', () => {
    expect(fitWithin(3000, 6000, 1600)).toEqual({ width: 800, height: 1600 });
    expect(fitWithin(6000, 3000, 1600)).toEqual({ width: 1600, height: 800 });
  });

  it('ein Bild, das schon passt, bleibt unverändert', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });
});

/** Ein gestellter Encoder: Die Größe richtet sich nach einer Funktion, die Aufrufe werden mitgeschrieben. */
function encoder(sizeOf: (step: EncodeStep, call: number) => number) {
  const calls: EncodeStep[] = [];
  return {
    calls,
    encode: async (step: EncodeStep) => {
      calls.push(step);
      return { size: sizeOf(step, calls.length - 1), step };
    },
  };
}

describe('encodeWithin', () => {
  it('die Leiter beginnt mit voller Größe und hoher Qualität, die Qualität sinkt, erst danach wird das Bild kleiner', () => {
    const steps = ENCODE_STEPS;
    expect(steps[0]).toMatchObject({ scale: 1 });
    const full = steps.filter((s) => s.scale === 1);
    expect(full.length).toBeGreaterThan(1);
    expect(full.map((s) => s.quality)).toEqual([...full.map((s) => s.quality)].sort((a, b) => b - a));
    expect(steps.slice(0, full.length)).toEqual(full);
    const smaller = steps.slice(full.length).map((s) => s.scale);
    expect(smaller.length).toBeGreaterThan(0);
    expect(smaller.every((scale) => scale < 1)).toBe(true);
    expect(smaller).toEqual([...smaller].sort((a, b) => b - a));
  });

  it('ein erster Versuch im Ziel genügt – es wird nicht weiter kodiert', async () => {
    const { encode, calls } = encoder(() => PHOTO_TARGET_BYTES - 1);
    const best = await encodeWithin(encode);
    expect(calls).toEqual([ENCODE_STEPS[0]]);
    expect(best.step).toEqual(ENCODE_STEPS[0]);
  });

  it('bis zehn Prozent über dem Ziel gelten noch als getroffen', async () => {
    const { encode, calls } = encoder(() => Math.floor(PHOTO_TARGET_BYTES * 1.1));
    await encodeWithin(encode);
    expect(calls).toHaveLength(1);
  });

  it('zu große Versuche führen die Leiter hinunter, bis das Ziel getroffen ist', async () => {
    // Die Größe wächst mit Qualität und Fläche, wie bei einem echten JPEG.
    const sizeAt = (step: EncodeStep, full: number) => full * step.scale ** 2 * step.quality;
    const full = (PHOTO_TARGET_BYTES * 1.1) / (ENCODE_STEPS.find((s) => s.scale < 1)!.quality * ENCODE_STEPS.find((s) => s.scale < 1)!.scale ** 2) - 1;
    const { encode, calls } = encoder((step) => sizeAt(step, full));
    const best = await encodeWithin(encode);
    expect(best.size).toBeLessThanOrEqual(PHOTO_TARGET_BYTES * 1.1);
    // Alle Versuche davor waren zu groß, der gewählte ist der erste, der passt.
    expect(calls.slice(0, -1).every((step) => sizeAt(step, full) > PHOTO_TARGET_BYTES * 1.1)).toBe(true);
    expect(calls.length).toBeGreaterThan(1);
    expect(calls.at(-1)).toBe(best.step);
  });

  it('trifft keiner das Ziel, gilt der erste unter der Höchstgrenze', async () => {
    const between = Math.floor((PHOTO_TARGET_BYTES * 1.1 + LIMITS.photoBytes) / 2);
    const { encode, calls } = encoder((_step, call) => between + call);
    const best = await encodeWithin(encode);
    expect(calls).toHaveLength(ENCODE_STEPS.length);
    expect(best.step).toEqual(ENCODE_STEPS[0]);
  });

  it('ein erster Versuch über der Höchstgrenze wird übersprungen, wenn ein späterer sie einhält', async () => {
    const { encode } = encoder((_step, call) => (call < 2 ? LIMITS.photoBytes + 1 : LIMITS.photoBytes));
    const best = await encodeWithin(encode);
    expect(best.step).toEqual(ENCODE_STEPS[2]);
  });

  it('passt kein Versuch unter die Höchstgrenze, ist das Foto unbrauchbar', async () => {
    const { encode } = encoder(() => LIMITS.photoBytes + 1);
    await expect(encodeWithin(encode)).rejects.toBeInstanceOf(PhotoError);
    await expect(encodeWithin(encode)).rejects.toThrow("This photo can't be used. Try another one.");
  });

  it('mit eigener Leiter: genau deren Schritte werden versucht', async () => {
    const steps: EncodeStep[] = [{ scale: 1, quality: 0.5 }, { scale: 0.5, quality: 0.5 }];
    const { encode, calls } = encoder(() => LIMITS.photoBytes + 1);
    await expect(encodeWithin(encode, steps)).rejects.toBeInstanceOf(PhotoError);
    expect(calls).toEqual(steps);
  });
});

describe('base64', () => {
  it('Bytes → base64 → Bytes ergibt dasselbe, auch weit über die Stückgröße hinaus', () => {
    const bytes = new Uint8Array(PHOTO_TARGET_BYTES + 7);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + (i >> 8)) & 0xff;
    const text = bytesToBase64(bytes);
    expect(base64Bytes(text)).toBe(bytes.length);
    expect(base64ToBytes(text)).toEqual(bytes);
  });

  it('ein JPEG bleibt auf dem Weg ein JPEG', () => {
    const bytes = base64ToBytes(TEST_JPEG);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xff, 0xd8, 0xff]);
    expect(looksLikeJpeg(bytesToBase64(bytes))).toBe(true);
  });
});
