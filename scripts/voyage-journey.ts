// NUR FÜR TESTS: spielt die Test-Seereise (scripts/test-voyage.ts) über die echten Regeln, eine Aufgabe je Tag, mit dem
// ausgedachten Paar Ada (a) und Bao (b). Sie ist dabei das einzige Kapitel, das Haus beginnt also direkt mit ihr.
import generatedNext from '../generated-next/content.json' with { type: 'json' };
import type { ActionBody } from '../shared/actions.ts';
import { finishingSteps } from '../shared/autoplay.ts';
import { type Content, isTrip, toRulesContent } from '../shared/content-schema.ts';
import type { HouseState, HouseView, Slot } from '../shared/model.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../shared/rules.ts';
import { nextDay } from '../shared/time.ts';
import { deriveView } from '../shared/view.ts';
import { type BoatChapter, hasBoat } from '../src/lib/boat.ts';
import { VOYAGE_PREFIX } from './test-voyage.ts';

const found = (generatedNext as unknown as Content).chapters.find((c): c is BoatChapter => isTrip(c) && hasBoat(c) && c.taskOrder.every((id) => id.startsWith(VOYAGE_PREFIX)));
if (!found) throw new Error('Die Testinhalte enthalten keine Test-Seereise (npm run content:next)');
export const VOYAGE: BoatChapter = { ...found, number: 1 };
export const COURSE = `${VOYAGE_PREFIX}knowme-course`;

/** Antwort und Tipp eines Spielers auf die Kurswahl: 0 = Test Island, 1 = Test Reef. */
export type Course = Record<Slot, [own: number, guess: number]>;

export function sail(course?: Course) {
  const rules = toRulesContent({ chapters: [VOYAGE], viTerms: [] });
  let day = '2027-03-01';
  const ctx = (): RuleContext => ({ content: rules, now: `${day}T11:00:00.000Z` });
  let n = 0;
  let state = joinHouse(createHouse('house-sea', 'Ada', ctx()), 'Bao', ctx())!;
  const act = (slot: Slot, body: ActionBody) => {
    const applied = applyAction(state, slot, { ...body, id: `sea-action-${String(++n).padStart(4, '0')}`, at: ctx().now } as never, ctx());
    if (applied.result.outcome !== 'applied') throw new Error(`Abgelehnt: ${JSON.stringify(body)}`);
    state = applied.state;
  };
  const game = {
    act,
    get state(): HouseState {
      return state;
    },
    finish() {
      const { taskId } = state.task!;
      if (taskId === COURSE && course) {
        for (const slot of ['a', 'b'] as const) {
          const [own, guess] = course[slot].map((option) => ({ kind: 'choice' as const, option })) as [{ kind: 'choice'; option: number }, { kind: 'choice'; option: number }];
          act(slot, { type: 'knowme.submit', taskId, own, guess });
        }
      } else for (const step of finishingSteps(taskId, rules.chapters[0]!)) act(step.slot, step.action);
    },
    nextDay() {
      day = nextDay(day);
      state = advance(state, ctx());
    },
    /** Spielt, bis Aufgabe Nummer `k` offen ist (eine hinter der letzten: bis alle erledigt sind). */
    openTask(k: number) {
      while (state.done.length < k - 1) {
        game.finish();
        game.nextDay();
      }
      return game;
    },
    view: (you: Slot = 'a'): HouseView => deriveView(state, you, { content: rules, now: ctx().now, pairingCode: 'ABCD2345' }),
  };
  return game;
}
