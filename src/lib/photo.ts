// Ein Foto fürs Abschicken vorbereiten (Phase 9): dekodieren, auf höchstens PHOTO_MAX_SIDE verkleinern und als JPEG
// neu kodieren. Das Neukodieren verwirft EXIF und damit auch Ort und Aufnahmezeit – nur die Pixel gehen raus.
//
// Die Rechnung (fitWithin, encodeWithin, base64) ist rein und läuft in Vitest; nur shrinkPhoto braucht den Browser.
import { LIMITS } from '../../shared/limits.ts';
import { looksLikeJpeg, PHOTO_MAX_SIDE, PHOTO_TARGET_BYTES } from '../../shared/share.ts';

/** Fehler mit einem Text, der dem Nutzer gezeigt werden kann. */
export class PhotoError extends Error {
  constructor() {
    super("This photo can't be used. Try another one.");
  }
}

/** Ein Versuch beim Kodieren: Anteil der Größe, die das Bild nach der ersten Verkleinerung hat, und JPEG-Qualität. */
export interface EncodeStep {
  scale: number;
  quality: number;
}

/** Erst die volle Größe mit sinkender Qualität, dann kleinere Bilder – bis das Ziel (rund 300 KB) erreicht ist. */
export const ENCODE_STEPS: readonly EncodeStep[] = [
  { scale: 1, quality: 0.82 },
  { scale: 1, quality: 0.74 },
  { scale: 1, quality: 0.66 },
  { scale: 1, quality: 0.58 },
  { scale: 0.8, quality: 0.7 },
  { scale: 0.64, quality: 0.7 },
  { scale: 0.5, quality: 0.7 },
];

/** Ein Versuch darf das Ziel um diesen Faktor überschreiten – ein paar KB mehr sind kein Grund, das Bild zu verkleinern. */
const TARGET_TOLERANCE = 1.1;

/** Größe auf dem Bildschirm: längste Seite höchstens `max`, Seitenverhältnis bleibt, Kleineres bleibt unverändert. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= max) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const factor = max / longest;
  return { width: Math.max(1, Math.min(max, Math.round(width * factor))), height: Math.max(1, Math.min(max, Math.round(height * factor))) };
}

/**
 * Kodiert nach der Leiter, bis ein Ergebnis das Ziel trifft. Trifft keines das Ziel, gilt das erste, das noch unter
 * der Höchstgrenze liegt; passt auch das nicht, ist das Foto unbrauchbar.
 */
export async function encodeWithin<T extends { size: number }>(encode: (step: EncodeStep) => Promise<T>, steps: readonly EncodeStep[] = ENCODE_STEPS): Promise<T> {
  let fallback: T | null = null;
  for (const step of steps) {
    const result = await encode(step);
    if (result.size <= PHOTO_TARGET_BYTES * TARGET_TOLERANCE) return result;
    if (fallback === null && result.size <= LIMITS.photoBytes) fallback = result;
  }
  if (fallback === null) throw new PhotoError();
  return fallback;
}

/** Bytes → base64 (in Stücken, damit `String.fromCharCode` bei großen Bildern nicht über die Argumentgrenze stolpert). */
export function bytesToBase64(bytes: Uint8Array): string {
  const piece = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += piece) binary += String.fromCharCode(...bytes.subarray(i, i + piece));
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  release(): void;
}

/** Dekodiert so, dass die Ausrichtung aus EXIF schon angewendet ist (iPhone-Fotos liegen oft gedreht in der Datei). */
async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Ältere Safari-Versionen kennen die Option nicht oder das Format nicht: dann über <img>.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PhotoError())), 'image/jpeg', quality));
}

/** Foto auswählen → JPEG (base64 ohne Präfix) mit Maßen, bereit für `share.submit`. */
export async function shrinkPhoto(file: Blob): Promise<{ jpeg: string; width: number; height: number }> {
  try {
    const image = await decode(file);
    try {
      if (!(image.width > 0 && image.height > 0)) throw new PhotoError();
      const base = fitWithin(image.width, image.height, PHOTO_MAX_SIDE);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new PhotoError();
      const best = await encodeWithin(async ({ scale, quality }) => {
        const size = { width: Math.max(1, Math.round(base.width * scale)), height: Math.max(1, Math.round(base.height * scale)) };
        canvas.width = size.width;
        canvas.height = size.height;
        // Weiß unterlegen: Ein PNG mit durchsichtigen Stellen würde sonst schwarz.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, size.width, size.height);
        context.drawImage(image.source, 0, 0, size.width, size.height);
        const blob = await toBlob(canvas, quality);
        return { ...size, blob, size: blob.size };
      });
      const jpeg = bytesToBase64(new Uint8Array(await best.blob.arrayBuffer()));
      // Kann der Browser kein JPEG, liefert toBlob ein PNG – das darf nicht losgeschickt werden.
      if (!looksLikeJpeg(jpeg)) throw new PhotoError();
      return { jpeg, width: best.width, height: best.height };
    } finally {
      image.release();
    }
  } catch (error) {
    throw error instanceof PhotoError ? error : new PhotoError();
  }
}
