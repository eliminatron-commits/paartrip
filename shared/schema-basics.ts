// Bausteine, die jedes Schema der Inhalte benutzt.
import { z } from 'zod';

export const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'nur a-z, 0-9 und Bindestriche');
export const text = z.string().trim().min(1);

export const wordCount = (s: string) => s.trim().split(/\s+/).length;
/** Ein Text zum Vorlesen zwischendurch (Szene am Meilenstein, Begegnung im Hafen). */
export const sceneText = (what: string) => text.refine((s) => wordCount(s) >= 60 && wordCount(s) <= 100, `${what} braucht 60–100 Wörter`);

/** Inline-SVG aus einer .svg-Datei: viewBox und Inhalt des Wurzelelements. */
export const svgArtSchema = z.strictObject({ viewBox: text, body: text });
export type SvgArt = z.infer<typeof svgArtSchema>;

/** "0 0 400 260" → Zahlen; null, wenn die viewBox nicht aus vier Zahlen besteht. */
export function viewBoxOf(art: SvgArt): { x: number; y: number; width: number; height: number } | null {
  const parts = art.viewBox.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x = 0, y = 0, width = 0, height = 0] = parts;
  return { x, y, width, height };
}
