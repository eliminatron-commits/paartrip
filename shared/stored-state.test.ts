// Stände, die eine frühere Version gespeichert hat, müssen sich weiter abgleichen lassen.
import { describe, expect, it } from 'vitest';
import generated from '../generated/content-rules.json';
import type { RulesContent } from './content-schema.ts';
import type { HouseState } from './model.ts';
import { advance, createHouse, joinHouse, type RuleContext } from './rules.ts';
import { type StoredHouseState, upgradeState } from './stored-state.ts';
import { deriveView } from './view.ts';
import before from './fixtures/house-before-phase7.json';
import viewBeforeA from './fixtures/view-before-phase7-a.json';
import viewBeforeB from './fixtures/view-before-phase7-b.json';

const content = generated as unknown as RulesContent;
const chapter = content.chapters[0]!;
const ctx: RuleContext = { content, now: '2026-11-12T10:00:00.000Z' };
const question = chapter.tasks.find((t) => t.type === 'knowme' && t.answer.kind === 'choice')!;

const viewOf = (state: HouseState) => deriveView(state, 'a', { content, now: ctx.now, pairingCode: 'TESTCODE' });

/**
 * Ein Haus, wie Phase 3 es gespeichert hat: keine laufende Aufgabe, und die erledigte Frage aus dem
 * damaligen Test-Knopf ohne das Feld `judged`. Einmal durch JSON geschickt, wie es aus der Datenbank kommt.
 */
function fromPhase3(): StoredHouseState {
  const house = joinHouse(createHouse('house-1', 'Ada', ctx), 'Bao', ctx)!;
  const stored: StoredHouseState = {
    ...house,
    task: null,
    done: [
      {
        taskId: question.id,
        completedAt: ctx.now,
        progress: {
          type: 'knowme',
          submissions: {
            a: { own: { kind: 'choice', option: 0 }, guess: { kind: 'choice', option: 1 } },
            b: { own: { kind: 'choice', option: 1 }, guess: { kind: 'choice', option: 1 } },
          },
          hearts: ['a'],
        },
      },
    ],
  };
  return JSON.parse(JSON.stringify(stored)) as StoredHouseState;
}

describe('gespeicherte Stände früherer Versionen', () => {
  it('ein Stand aus Phase 3 ergibt eine Sicht – das fehlende Feld wird beim Laden ergänzt', () => {
    const stored = fromPhase3();
    // So, wie er gespeichert ist, scheitert die Sicht: Genau daran hinge sonst jeder Abgleich.
    expect(() => viewOf(stored as HouseState)).toThrow();

    const state = upgradeState(stored);
    expect(viewOf(state).done).toMatchObject([{ taskId: question.id, progress: { type: 'knowme', hearts: ['a'], judged: [] } }]);
  });

  it('danach geht es mit der ersten Aufgabe weiter, die das Haus noch nicht erledigt hat', () => {
    const state = advance(upgradeState(fromPhase3()), ctx);
    const next = chapter.tasks.find((t) => t.id !== question.id)!;
    expect(state.task).toMatchObject({ taskId: next.id, completedAt: null });
    expect(viewOf(state).task).toMatchObject({ taskId: next.id });
  });

  it('auch an der laufenden Aufgabe wird das Feld ergänzt', () => {
    const stored = fromPhase3();
    stored.task = { taskId: question.id, availableOn: '2026-11-12', completedAt: null, progress: { type: 'knowme', submissions: {}, hearts: [] } };
    expect(upgradeState(stored).task?.progress).toEqual({ type: 'knowme', submissions: {}, hearts: [], judged: [] });
  });

  it('ein Stand in heutiger Form bleibt, wie er ist', () => {
    const house = joinHouse(createHouse('house-1', 'Ada', ctx), 'Bao', ctx)!;
    expect(upgradeState(house)).toEqual(house);
  });
});

// Geschrieben vom Code vor Phase 7 (Commit 0bc3b49): ein ausgedachtes Paar nach 23 von 30 Aufgaben – so weit
// war das echte Paar, als der Kapitelwechsel kam. Mit offenem Bauzug, geheimen Gutscheinen, angefragtem und
// eingelöstem Einlösen und einer Szene, die erst a gesehen hat.
describe('Stand von vor Phase 7', () => {
  const stored = () => JSON.parse(JSON.stringify(before.state)) as StoredHouseState;
  const at = { content, now: before.now, pairingCode: 'FIXTURE2' };

  it('ergibt dieselbe Sicht wie vorher, nur um das Kapitel der Gutscheine und die leere Liste früherer Kapitel ergänzt', () => {
    const state = upgradeState(stored());
    for (const [you, old] of [['a', viewBeforeA], ['b', viewBeforeB]] as const) {
      expect(deriveView(state, you, at)).toEqual({ ...old, coupons: old.coupons.map((c) => ({ ...c, chapter: 1 })), past: [] });
    }
  });

  it('verliert nichts: Jedes gespeicherte Feld steht unverändert im neuen Stand', () => {
    const state = upgradeState(stored());
    const { coupons, ...rest } = before.state;
    expect(state).toMatchObject(rest);
    expect(state.coupons).toEqual(coupons.map((c) => ({ ...c, chapter: 1 })));
    expect(state.past).toEqual([]);
    // Das eine Kapitel begann mit dem Einzug von b.
    expect(state.chapterStartedAt).toBe(before.state.players.b.joinedAt);
  });

  it('ein zweites Upgrade ändert nichts, auch nach dem Speichern', () => {
    const once = upgradeState(stored());
    expect(upgradeState(once)).toEqual(once);
    expect(upgradeState(JSON.parse(JSON.stringify(once)) as StoredHouseState)).toEqual(once);
  });

  it('spielt danach weiter: Die nächste Aufgabe kommt wie vorher', () => {
    const state = upgradeState(stored());
    const tomorrow = advance(state, { content, now: '2026-12-08T11:00:00.000Z' });
    expect(tomorrow.chapter).toBe(1);
    expect(tomorrow.done).toHaveLength(23);
  });
});

