// Notiz- und Foto-Aufgaben (Phase 9): wer beiträgt, was eine gültige Abgabe ist, welche Fotos eine Sicht nennt
// und wie ein Foto für D1 in Stücke zerlegt wird. Reine Funktionen für Regeln, Worker, Gerät und Tests.
//
// Vom Nutzer entschieden (2026-12-07): Wer beiträgt, legt die Aufgabe fest (einer oder beide); eine Foto-Aufgabe
// ist ein Foto mit optionalem kurzem Satz, eine Notiz reiner Text; abgeschickt ist endgültig; Fotos mit
// längster Seite 1600 px, rund 300 KB.
import type { PhotoUpload } from './actions.ts';
import type { ShareTask } from './content-schema.ts';
import { LIMITS } from './limits.ts';
import type { HouseState, HouseView, PhotoRef, ShareEntry, Slot, TaskProgress, TaskProgressView } from './model.ts';

/** Längste Seite eines Fotos in Pixeln. */
export const PHOTO_MAX_SIDE = 1600;
/** So groß soll ein Foto als JPEG etwa werden; höchstens LIMITS.photoBytes. */
export const PHOTO_TARGET_BYTES = 300_000;
/**
 * Ein Foto liegt in D1 in Stücken dieser Länge (base64-Zeichen). Eine SQL-Anweisung darf in D1 höchstens 100 KB
 * groß sein; ob gebundene Parameter mitzählen, ist nicht dokumentiert – so passt es in jedem Fall.
 */
export const PHOTO_CHUNK_CHARS = 90_000;
/** So lange darf ein Abgleich mit Foto dauern (mobiles Netz), statt der üblichen 15 s. */
export const PHOTO_TIMEOUT_MS = 90_000;

/** Wer zu einer Notiz- oder Foto-Aufgabe beiträgt. */
export function contributorsOf(task: Pick<ShareTask, 'doer'>): Slot[] {
  return task.doer === 'both' ? ['a', 'b'] : [task.doer];
}

/** Haben alle Beitragenden abgegeben? Dann ist die Aufgabe erledigt und jeder Beitrag für beide sichtbar. */
export function allIn(progress: Pick<Extract<TaskProgress, { type: 'share' }>, 'contributors' | 'entries'>): boolean {
  return progress.contributors.every((slot) => progress.entries[slot] !== undefined);
}

/**
 * Sieht ein base64-Text wie ein JPEG aus? Geprüft wird nur, was billig ist (der Worker hat 10 ms CPU): JPEG beginnt
 * mit FF D8 FF, base64 "/9j/"; die Länge ist ein Vielfaches von 4. Das Bild selbst rechnet niemand nach.
 */
export function looksLikeJpeg(jpeg: string): boolean {
  return jpeg.startsWith('/9j/') && jpeg.length % 4 === 0 && jpeg.length <= LIMITS.photoChars;
}

/** Die Byte-Größe eines base64-Texts. */
export function base64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
}

/**
 * Der Beitrag, der aus einer Abgabe wird – oder null, wenn sie nicht zur Aufgabe passt: Foto-Aufgabe ohne Foto,
 * Notiz mit Foto oder ohne Text, Text zu lang, Foto zu groß oder mit unmöglichen Maßen. Das Bild selbst kommt
 * nicht in den Beitrag, nur sein Verweis.
 */
export function shareEntry(spec: Pick<ShareTask, 'kind'>, text: string | null, photo: PhotoUpload | null, at: string): ShareEntry | null {
  const trimmed = text?.trim() ?? '';
  if (spec.kind === 'note') {
    if (photo !== null || trimmed.length === 0 || trimmed.length > LIMITS.noteLength) return null;
    return { text: trimmed, photo: null, at };
  }
  if (!photo || trimmed.length > LIMITS.captionLength) return null;
  const side = (n: number) => Number.isInteger(n) && n >= 1 && n <= PHOTO_MAX_SIDE;
  if (!side(photo.width) || !side(photo.height) || !looksLikeJpeg(photo.jpeg)) return null;
  return { text: trimmed.length > 0 ? trimmed : null, photo: { id: photo.id, width: photo.width, height: photo.height }, at };
}

function entriesOf(progress: TaskProgress | TaskProgressView): (ShareEntry | null | undefined)[] {
  if (progress.type !== 'share') return [];
  return 'entries' in progress ? Object.values(progress.entries) : [progress.mine, progress.theirs];
}

const photoIds = (entries: (ShareEntry | null | undefined)[]): string[] => entries.flatMap((entry) => (entry?.photo ? [entry.photo.id] : []));

/** Jede Foto-id, die der Stand kennt – laufende Aufgabe, erledigte, frühere Kapitel. Eine id gibt es nur einmal. */
export function photoIdsOf(state: Pick<HouseState, 'task' | 'done' | 'past'>): Set<string> {
  const done = [...state.done, ...state.past.flatMap((p) => p.done)];
  return new Set([...(state.task ? photoIds(entriesOf(state.task.progress)) : []), ...done.flatMap((d) => photoIds(entriesOf(d.progress)))]);
}

/**
 * Die Fotos, die diese Sicht nennt – genau die darf das Gerät abrufen (GET /photos/:id) und vorhalten.
 * Was die Sicht verbirgt, nennt sie nicht; die Filterung bleibt damit an der einen Stelle (deriveView).
 */
export function visiblePhotoIds(view: Pick<HouseView, 'task' | 'done' | 'past'>): Set<string> {
  const done = [...view.done, ...view.past.flatMap((p) => p.done)];
  return new Set([...(view.task ? photoIds(entriesOf(view.task.progress)) : []), ...done.flatMap((d) => photoIds(entriesOf(d.progress)))]);
}

/** Zerlegt ein Foto (base64) in Stücke für D1. */
export function chunks(base64: string, size = PHOTO_CHUNK_CHARS): string[] {
  const parts: string[] = [];
  for (let start = 0; start < base64.length; start += size) parts.push(base64.slice(start, start + size));
  return parts;
}

/** Verweis eines Fotos ohne Bild (für Sicht und Warteschlange der Oberfläche). */
export function photoRef(photo: PhotoRef): PhotoRef {
  return { id: photo.id, width: photo.width, height: photo.height };
}
