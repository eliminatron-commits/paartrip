// Was dieses Gerät sich von Filmen merkt. Gilt sofort über `ui`, auch wenn sich der Merker nicht sichern lässt: Schlimmstenfalls
// kommt ein Film nach einem Neustart noch einmal.
import { session, updateSettings } from '../lib/session.svelte.ts';
import { ui } from '../lib/ui.svelte.ts';

type Note = 'filmsShown' | 'filmsSeen';

export const noted = (note: Note): string[] => [...new Set([...session.settings[note], ...ui[note]])];

export function noteFilm(note: Note, key: string): void {
  if (noted(note).includes(key)) return;
  ui[note].push(key);
  updateSettings({ [note]: noted(note) }).catch((error: unknown) => console.error(error));
}
