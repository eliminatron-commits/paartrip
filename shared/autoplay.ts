// Die Schritte, mit denen zwei Spieler eine Aufgabe abschließen würden – für Tests und den lokalen
// Testserver, die schnell zu einem Bauzug oder Meilenstein kommen wollen. Es sind die echten Aktionen der
// Spieler; angewendet werden sie über die echten Regeln. Die App selbst nutzt das nicht.
import type { ActionBody } from './actions.ts';
import type { RulesChapter } from './content-schema.ts';
import { type ActiveTask, type KnowMeAnswer, otherSlot, type Slot } from './model.ts';
import { WHO_PICKS } from './knowme.ts';
import { contributorsOf } from './share.ts';
import { canSolve } from './puzzles/kinds.ts';
import { hasActed, receiversOf } from './rules.ts';

/** Ein winziges, echtes JPEG (8×6, im Test-Browser erzeugt) – für Testserver und Tests, die eine Foto-Aufgabe abschließen. */
export const TEST_JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAZEAEAAgMAAAAAAAAAAAAAAAAAAgUGIjH/xAAVAQEBAAAAAAAAAAAAAAAAAAAFBv/EABoRAAAHAAAAAAAAAAAAAAAAAAABAgMEEyH/2gAMAwEAAhEDEQA/AI4xWw04AnJjirD0KxG01lg//9k=';
export const TEST_JPEG_SIZE = { width: 8, height: 6 } as const;

export interface Step {
  slot: Slot;
  action: ActionBody;
}

/**
 * Was fehlt, bis die Aufgabe für beide erledigt ist, in der Reihenfolge a vor b. `acted`: wer seinen Teil
 * schon getan hat. Bei Kennst-du-mich tippt a richtig und b daneben; über frei getippte Antworten
 * entscheidet hier niemand.
 */
export function finishingSteps(taskId: string, chapter: RulesChapter, acted: Slot[] = []): Step[] {
  const spec = chapter.tasks.find((t) => t.id === taskId);
  if (!spec) return [];
  switch (spec.type) {
    case 'puzzle':
      return [{ slot: canSolve(spec.kind, 'lead') ? spec.lead : otherSlot(spec.lead), action: { type: 'puzzle.solve', taskId } }];
    case 'knowme': {
      // Antwort 0 und Antwort 1 sind bei jeder Art verschieden genug, dass Tipp 1 auf Antwort 0 nicht zählt.
      const answer = (i: number): KnowMeAnswer => {
        switch (spec.answer.kind) {
          case 'choice':
            return { kind: 'choice', option: i % spec.answer.options.length };
          case 'text':
          case 'sentence':
            return { kind: 'text', text: `Answer ${i + 1}` };
          case 'who':
            return { kind: 'who', who: WHO_PICKS[i % WHO_PICKS.length]! };
          case 'scale':
            return { kind: 'scale', value: 2 + 5 * (i % 2) };
          case 'rank': {
            const size = spec.answer.items.length;
            return { kind: 'rank', order: Array.from({ length: size }, (_, place) => (place + i) % size) };
          }
        }
      };
      const plays: Record<Slot, { own: KnowMeAnswer; guess: KnowMeAnswer }> = {
        a: { own: answer(0), guess: answer(1) },
        b: { own: answer(1), guess: answer(1) },
      };
      return (['a', 'b'] as const).filter((slot) => !acted.includes(slot)).map((slot): Step => ({ slot, action: { type: 'knowme.submit', taskId, ...plays[slot] } }));
    }
    case 'reallife':
      return receiversOf(spec)
        .filter((slot) => !acted.includes(slot))
        .map((slot): Step => ({ slot, action: { type: 'reallife.confirm', taskId } }));
    case 'share':
      return contributorsOf(spec)
        .filter((slot) => !acted.includes(slot))
        .map(
          (slot): Step => ({
            slot,
            action:
              spec.kind === 'note'
                ? { type: 'share.submit', taskId, text: `A note from ${slot}`, photo: null }
                : { type: 'share.submit', taskId, text: null, photo: { id: `${taskId}-${slot}`, width: TEST_JPEG_SIZE.width, height: TEST_JPEG_SIZE.height, jpeg: TEST_JPEG } },
          }),
        );
  }
}

/** Dasselbe für die laufende Aufgabe eines Stands; leer, wenn keine offen ist. */
export function stepsToFinish(task: Pick<ActiveTask, 'taskId' | 'completedAt' | 'progress'> | null, chapter: RulesChapter): Step[] {
  if (!task || task.completedAt !== null) return [];
  return finishingSteps(
    task.taskId,
    chapter,
    (['a', 'b'] as const).filter((slot) => hasActed(task.progress, slot)),
  );
}
