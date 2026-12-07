// Längen und der Kopplungscode – von Oberfläche, Prüfung der Anfragen und Worker gemeinsam genutzt.

export const LIMITS = {
  nameLength: 24,
  couponTextLength: 200,
  knowMeTextLength: 120,
  /** Notiz-Aufgabe (Phase 9). Der Stand trägt jede Notiz dauerhaft – shared/share.test.ts prüft die Größe des Stands. */
  noteLength: 600,
  /** Bildunterschrift einer Foto-Aufgabe. */
  captionLength: 140,
  /** Ein Foto als JPEG höchstens so groß (Ziel: PHOTO_TARGET_BYTES in shared/share.ts). */
  photoBytes: 450_000,
  /** Dasselbe als base64: 4 Zeichen je 3 Bytes. */
  photoChars: 600_000,
  /** Aktionen je Abgleich; das Gerät reicht eine längere Warteschlange in Teilen ein. */
  actionsPerSync: 50,
} as const;

/** Kopplungscode: 8 Zeichen ohne verwechselbare (kein 0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 8;

/** So lange gilt ein Code zum Neu-Verbinden (einmal einlösbar). */
export const RELINK_HOURS = 24;

/** Vereinheitlicht eine Code-Eingabe: Großbuchstaben, ohne Leerzeichen und Bindestriche. */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** Anzeigeform "ABCD-EFGH". */
export function formatCode(code: string): string {
  return code.length === CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
