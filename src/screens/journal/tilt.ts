// Ein Abzug im Tagebuch liegt leicht schief – aber immer gleich schief: Der Winkel folgt dem Schlüssel (der Foto-id),
// nicht dem Zufall, sonst sprängen die Bilder bei jedem Abgleich.

/** Winkel in Grad zwischen -spread und +spread, stabil für denselben Schlüssel. */
export function tilt(key: string, spread: number): number {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  // Schlussmischung, damit sich ähnliche Schlüssel (…-1, …-2) in den Winkeln unterscheiden.
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash ^= hash >>> 16;
  const unit = (hash >>> 0) % 1000;
  return Math.round(((unit / 999) * 2 - 1) * spread * 10) / 10;
}
