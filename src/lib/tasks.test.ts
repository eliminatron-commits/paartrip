import { describe, expect, it } from 'vitest';
import generated from '../../generated/content.json';
import type { Action, ActionBody } from '../../shared/actions.ts';
import { stepsToFinish, TEST_JPEG, TEST_JPEG_SIZE } from '../../shared/autoplay.ts';
import type { Chapter, Content, Task } from '../../shared/content-schema.ts';
import { type HouseState, type HouseView, type KnowMeAnswer, otherSlot, type Slot } from '../../shared/model.ts';
import { advance, applyAction, createHouse, joinHouse, type RuleContext } from '../../shared/rules.ts';
import { nextDay } from '../../shared/time.ts';
import { FORMAT_QUESTIONS, SHARE_TASKS } from '../../scripts/test-chapter.ts';
import { deriveView } from '../../shared/view.ts';
import { lastShared, myStepOpen, reveals, taskSent, today, todayWaits } from './tasks.ts';

// Die Sichten entstehen wie im Betrieb: Regeln anwenden, dann für einen Spieler ableiten.
const full = generated as unknown as Content;
const real = full.chapters[0]!;
const DAY = '2026-11-09';

const pick = (match: (task: Task) => boolean): Task => {
  const task = real.tasks.find(match);
  if (!task) throw new Error('Aufgabe fehlt in den Inhalten');
  return task;
};
const puzzle = pick((t) => t.type === 'puzzle');
const choiceQuestion = pick((t) => t.type === 'knowme' && t.answer.kind === 'choice');
const textQuestion = pick((t) => t.type === 'knowme' && t.answer.kind === 'text');
const forOne = pick((t) => t.type === 'reallife' && t.doer !== 'both');

/** Ein Kapitel mit genau diesen Aufgaben, in dieser Reihenfolge. */
function game(...tasks: Task[]) {
  const chapter: Chapter = { ...real, taskOrder: tasks.map((t) => t.id), tasks };
  const content: Content = { ...full, chapters: [chapter] };
  const at = (day: string): RuleContext => ({ content, now: `${day}T11:00:00.000Z` });
  let n = 0;
  const act = (body: ActionBody, day: string): Action => ({ ...body, id: `tasks-action-${String(++n).padStart(4, '0')}`, at: at(day).now }) as Action;
  return {
    chapter,
    start: (): HouseState => joinHouse(createHouse('house-1', 'Ada', at(DAY)), 'Bao', at(DAY))!,
    play(state: HouseState, slot: Slot, body: ActionBody, day = DAY): HouseState {
      const applied = applyAction(state, slot, act(body, day), at(day));
      expect(applied.result, JSON.stringify(body)).toMatchObject({ outcome: 'applied' });
      return applied.state;
    },
    /** Beide erledigen die laufende Aufgabe; danach beginnt der nächste Tag. */
    finish(state: HouseState, day = DAY): HouseState {
      for (const step of stepsToFinish(state.task, chapter)) state = this.play(state, step.slot, step.action, day);
      return advance(state, at(nextDay(day)));
    },
    view: (state: HouseState, you: Slot, day = DAY): HouseView => deriveView(state, you, { content, now: at(day).now, pairingCode: 'ABCD2345' }),
    queued: (body: ActionBody): Action[] => [act(body, DAY)],
  };
}

describe('die Tagesaufgabe', () => {
  it('ohne zweiten Spieler gibt es keine; danach die erste der Reihenfolge samt ihrem Inhalt', () => {
    const g = game(puzzle, choiceQuestion);
    const content: Content = { ...full, chapters: [g.chapter] };
    const alone = createHouse('house-1', 'Ada', { content, now: `${DAY}T11:00:00.000Z` });
    expect(today(g.view(alone, 'a'), g.chapter)).toBeNull();

    const now = today(g.view(g.start(), 'b'), g.chapter);
    expect(now).toMatchObject({ done: false, spec: { id: puzzle.id }, task: { taskId: puzzle.id } });
  });

  it('eine erledigte Aufgabe bleibt als erledigt stehen, bis die nächste erscheint', () => {
    const g = game(puzzle, choiceQuestion);
    let state = g.start();
    for (const step of stepsToFinish(state.task, g.chapter)) state = g.play(state, step.slot, step.action);
    expect(today(g.view(state, 'a'), g.chapter)).toMatchObject({ done: true, spec: { id: puzzle.id } });
    expect(g.view(state, 'a').nextTaskOn).toBe(nextDay(DAY));
  });

  it('eine Aufgabe, die diese Version der App nicht kennt, ergibt keine statt eines Fehlers', () => {
    const g = game(puzzle);
    const other: Chapter = { ...g.chapter, tasks: [] };
    expect(today(g.view(g.start(), 'a'), other)).toBeNull();
  });
});

describe('was in der App auf mich wartet', () => {
  it('ein offenes Rätsel wartet auf beide – bis die eigene Lösung unterwegs ist', () => {
    const g = game(puzzle);
    const state = g.start();
    for (const you of ['a', 'b'] as const) {
      const view = g.view(state, you);
      expect(myStepOpen(today(view, g.chapter), you, [])).toBe(true);
      expect(todayWaits(view, g.chapter, [])).toBe(true);
    }
    const sent = g.queued({ type: 'puzzle.solve', taskId: puzzle.id });
    expect(taskSent(sent, 'puzzle.solve', puzzle.id)).toBe(true);
    expect(taskSent(sent, 'puzzle.solve', 'another-task')).toBe(false);
    expect(todayWaits(g.view(state, 'a'), g.chapter, sent)).toBe(false);
  });

  it('eine Frage wartet auf den, der noch nicht abgegeben hat', () => {
    const g = game(choiceQuestion);
    const submit: ActionBody = { type: 'knowme.submit', taskId: choiceQuestion.id, own: { kind: 'choice', option: 0 }, guess: { kind: 'choice', option: 1 } };
    const open = g.start();
    expect(todayWaits(g.view(open, 'a'), g.chapter, [])).toBe(true);
    // Abgeschickt, aber noch nicht beim Server: nicht noch einmal anbieten.
    expect(todayWaits(g.view(open, 'a'), g.chapter, g.queued(submit))).toBe(false);

    const half = g.play(open, 'a', submit);
    expect(todayWaits(g.view(half, 'a'), g.chapter, [])).toBe(false);
    expect(todayWaits(g.view(half, 'b'), g.chapter, [])).toBe(true);
  });

  it('eine Aufgabe im echten Leben wartet in der App nur auf den, der den Erhalt bestätigt', () => {
    if (forOne.type !== 'reallife' || forOne.doer === 'both') throw new Error('Aufgabe für einen erwartet');
    const g = game(forOne);
    const state = g.start();
    const receiver = otherSlot(forOne.doer);
    expect(todayWaits(g.view(state, forOne.doer), g.chapter, [])).toBe(false);
    expect(todayWaits(g.view(state, receiver), g.chapter, [])).toBe(true);
    expect(todayWaits(g.view(state, receiver), g.chapter, g.queued({ type: 'reallife.confirm', taskId: forOne.id }))).toBe(false);
  });

  it('ist alles erledigt, wartet nichts', () => {
    const g = game(puzzle);
    const state = g.finish(g.start());
    for (const you of ['a', 'b'] as const) expect(todayWaits(g.view(state, you), g.chapter, [])).toBe(false);
  });
});

describe('aufgedeckte Fragen', () => {
  const text = (value: string) => ({ kind: 'text', text: value }) as const;

  it('vor beidseitiger Abgabe gibt es nichts aufzudecken', () => {
    const g = game(choiceQuestion);
    const half = g.play(g.start(), 'a', { type: 'knowme.submit', taskId: choiceQuestion.id, own: { kind: 'choice', option: 0 }, guess: { kind: 'choice', option: 1 } });
    expect(reveals(g.view(half, 'a'), g.chapter, [])).toEqual([]);
    expect(reveals(g.view(half, 'b'), g.chapter, [])).toEqual([]);
  });

  it('Auswahlfrage: jeder sieht beide Antworten und Tipps aus seiner Sicht, Treffer als Herz', () => {
    if (choiceQuestion.type !== 'knowme' || choiceQuestion.answer.kind !== 'choice') throw new Error('Auswahlfrage erwartet');
    const options = choiceQuestion.answer.options;
    const g = game(choiceQuestion, puzzle);
    // a sagt 0 und tippt bei b richtig auf 1; b sagt 1 und tippt bei a daneben.
    let state = g.play(g.start(), 'a', { type: 'knowme.submit', taskId: choiceQuestion.id, own: { kind: 'choice', option: 0 }, guess: { kind: 'choice', option: 1 } });
    state = g.play(state, 'b', { type: 'knowme.submit', taskId: choiceQuestion.id, own: { kind: 'choice', option: 1 }, guess: { kind: 'choice', option: 1 } });

    expect(reveals(g.view(state, 'a'), g.chapter, [])).toEqual([
      {
        taskId: choiceQuestion.id,
        n: 1,
        question: choiceQuestion.question,
        mine: { answer: options[0], theirGuess: options[1] },
        theirs: { answer: options[1], myGuess: options[1] },
        myHeart: true,
        theirHeart: false,
        myVerdict: 'none',
        theirVerdict: false,
        places: null,
      },
    ]);
    expect(reveals(g.view(state, 'b'), g.chapter, [])).toMatchObject([
      { mine: { answer: options[1], theirGuess: options[1] }, theirs: { answer: options[0], myGuess: options[1] }, myHeart: false, theirHeart: true },
    ]);
  });

  it('sie bleibt stehen, bis die nächste Aufgabe erledigt ist – auch wenn schon die nächste dran ist', () => {
    const g = game(choiceQuestion, puzzle, forOne);
    const next = g.finish(g.start());
    expect(today(g.view(next, 'a', nextDay(DAY)), g.chapter)).toMatchObject({ spec: { id: puzzle.id }, done: false });
    expect(reveals(g.view(next, 'a', nextDay(DAY)), g.chapter, [])).toHaveLength(1);

    const later = g.finish(next, nextDay(DAY));
    expect(reveals(g.view(later, 'a', nextDay(nextDay(DAY))), g.chapter, [])).toEqual([]);
  });

  it('frei getippte Antwort: Meine Entscheidung ist offen, dann unterwegs, dann gefallen', () => {
    const g = game(textQuestion, puzzle);
    let state = g.play(g.start(), 'a', { type: 'knowme.submit', taskId: textQuestion.id, own: text('Bananas'), guess: text('Rice') });
    state = g.play(state, 'b', { type: 'knowme.submit', taskId: textQuestion.id, own: text('Rice with egg'), guess: text('Strawberries') });

    const open = reveals(g.view(state, 'a'), g.chapter, []);
    expect(open).toMatchObject([{ mine: { answer: 'Bananas', theirGuess: 'Strawberries' }, theirs: { answer: 'Rice with egg', myGuess: 'Rice' }, myVerdict: 'open', theirVerdict: false, myHeart: false, theirHeart: false }]);
    expect(todayWaits(g.view(state, 'a'), g.chapter, [])).toBe(true);

    const judge: ActionBody = { type: 'knowme.judge', taskId: textQuestion.id, counts: true };
    expect(reveals(g.view(state, 'a'), g.chapter, g.queued(judge))).toMatchObject([{ myVerdict: 'sent' }]);
    expect(todayWaits(g.view(state, 'a'), g.chapter, g.queued(judge))).toBe(false);

    state = g.play(state, 'a', judge);
    // a hat entschieden: b's Tipp zählt. b sieht das Herz und dass über seinen Tipp entschieden ist.
    expect(reveals(g.view(state, 'a'), g.chapter, [])).toMatchObject([{ myVerdict: 'done', theirHeart: true, theirVerdict: false }]);
    expect(reveals(g.view(state, 'b'), g.chapter, [])).toMatchObject([{ myVerdict: 'open', myHeart: true, theirVerdict: true }]);
  });

  it('eine ältere Frage bleibt nur stehen, solange meine Entscheidung aussteht – das Neueste zuerst', () => {
    const g = game(textQuestion, choiceQuestion, puzzle);
    let state = g.finish(g.start());
    state = g.finish(state, nextDay(DAY));
    const day3 = nextDay(nextDay(DAY));

    // Beide haben über die erste Frage noch nicht entschieden: Sie steht unter der zuletzt beantworteten.
    expect(reveals(g.view(state, 'a', day3), g.chapter, []).map((r) => r.taskId)).toEqual([choiceQuestion.id, textQuestion.id]);
    state = g.play(state, 'a', { type: 'knowme.judge', taskId: textQuestion.id, counts: false }, day3);
    expect(reveals(g.view(state, 'a', day3), g.chapter, []).map((r) => r.taskId)).toEqual([choiceQuestion.id]);
    expect(reveals(g.view(state, 'b', day3), g.chapter, []).map((r) => r.taskId)).toEqual([choiceQuestion.id, textQuestion.id]);
  });

  it('eine Sicht, die das Gerät noch von einer früheren Version gespeichert hat, bringt nichts zum Absturz', () => {
    const g = game(textQuestion, puzzle);
    const view = g.view(g.finish(g.start()), 'a', nextDay(DAY));
    // Bis Phase 3 kannten Sichten das Feld `judged` nicht.
    const old = JSON.parse(JSON.stringify(view, (key, value: unknown) => (key === 'judged' ? undefined : value))) as HouseView;
    expect(JSON.stringify(old)).not.toContain('judged');
    expect(reveals(old, g.chapter, [])).toMatchObject([{ taskId: textQuestion.id, myVerdict: 'open', theirVerdict: false }]);
    expect(todayWaits(old, g.chapter, [])).toBe(true);
  });
});

describe('über den Kapitelwechsel', () => {
  const text = (value: string) => ({ kind: 'text', text: value }) as const;
  const puzzleTwo: Task = { ...puzzle, id: `t2-${puzzle.id}` };
  const choiceTwo: Task = { ...choiceQuestion, id: `t2-${choiceQuestion.id}` };

  /** Zwei Kapitel; das erste mit diesen Aufgaben, das zweite mit puzzleTwo und choiceTwo. */
  function twoChapters(...first: Task[]) {
    const one: Chapter = { ...real, taskOrder: first.map((t) => t.id), tasks: first };
    const two: Chapter = { ...real, number: 2, taskOrder: [puzzleTwo.id, choiceTwo.id], tasks: [puzzleTwo, choiceTwo] };
    const content: Content = { ...full, chapters: [one, two] };
    const at = (day: string): RuleContext => ({ content, now: `${day}T11:00:00.000Z` });
    let n = 0;
    const act = (body: ActionBody, day: string): Action => ({ ...body, id: `tasks-two-${String(++n).padStart(4, '0')}`, at: at(day).now }) as Action;
    const play = (state: HouseState, slot: Slot, body: ActionBody, day = DAY): HouseState => {
      const applied = applyAction(state, slot, act(body, day), at(day));
      expect(applied.result, JSON.stringify(body)).toMatchObject({ outcome: 'applied' });
      return applied.state;
    };
    /** Das erste Kapitel ist gespielt; am nächsten Tag beginnt das zweite, wie advance es täte (startChapter). */
    function inChapterTwo(): { state: HouseState; day: string } {
      let state = joinHouse(createHouse('house-1', 'Ada', at(DAY)), 'Bao', at(DAY))!;
      for (const [i, task] of first.entries()) {
        const day = i === 0 ? DAY : nextDay(DAY);
        state = advance(state, at(day));
        expect(state.task?.taskId).toBe(task.id);
        if (task.type === 'knowme' && task.answer.kind === 'text') {
          state = play(state, 'a', { type: 'knowme.submit', taskId: task.id, own: text('Bananas'), guess: text('Rice') }, day);
          state = play(state, 'b', { type: 'knowme.submit', taskId: task.id, own: text('Rice with egg'), guess: text('Strawberries') }, day);
        } else {
          for (const step of stepsToFinish(state.task, one)) state = play(state, step.slot, step.action, day);
        }
      }
      const day = nextDay(nextDay(DAY));
      const { done, buildTurns, placements, milestones } = state;
      const switched: HouseState = {
        ...state,
        past: [{ number: 1, startedAt: state.chapterStartedAt, endedAt: at(day).now, done, buildTurns, placements, milestones }],
        chapter: 2,
        chapterStartedAt: at(day).now,
        task: null,
        done: [],
        buildTurns: [],
        placements: [],
        milestones: [],
      };
      return { state: advance(switched, at(day)), day };
    }
    const view = (state: HouseState, you: Slot, day: string): HouseView => deriveView(state, you, { content, now: at(day).now, pairingCode: 'ABCD2345' });
    return { one, two, content, inChapterTwo, play, view };
  }

  it('die letzte Frage des alten Kapitels bleibt zu sehen, solange im neuen noch nichts erledigt ist', () => {
    if (choiceQuestion.type !== 'knowme') throw new Error('Auswahlfrage erwartet');
    const g = twoChapters(choiceQuestion);
    const { state, day } = g.inChapterTwo();
    const view = g.view(state, 'a', day);
    expect(view.done).toEqual([]);
    expect(view.past).toHaveLength(1);
    expect(reveals(view, g.two, [], g.content)).toMatchObject([{ taskId: choiceQuestion.id, n: 1, question: choiceQuestion.question, myVerdict: 'none' }]);
    // Ohne die Inhalte des alten Kapitels kennt die Funktion die Frage nicht – sie zeigt dann nichts statt eines Fehlers.
    expect(reveals(view, g.two, [])).toEqual([]);
  });

  it('sie weicht, sobald im neuen Kapitel die erste Aufgabe erledigt ist', () => {
    const g = twoChapters(choiceQuestion);
    let { state, day } = g.inChapterTwo();
    for (const step of stepsToFinish(state.task, g.two)) state = g.play(state, step.slot, step.action, day);
    const view = g.view(state, 'a', day);
    expect(view.done).toHaveLength(1);
    expect(reveals(view, g.two, [], g.content)).toEqual([]);
  });

  it('eine Frage des neuen Kapitels zählt wieder ab 1 und steht über der des alten, solange diese offen ist', () => {
    const g = twoChapters(textQuestion);
    let { state, day } = g.inChapterTwo();
    // Erste Aufgabe (Rätsel) erledigt, dann folgt die Frage am nächsten Tag.
    for (const step of stepsToFinish(state.task, g.two)) state = g.play(state, step.slot, step.action, day);
    day = nextDay(day);
    state = advance(state, { content: g.content, now: `${day}T11:00:00.000Z` });
    expect(state.task?.taskId).toBe(choiceTwo.id);
    for (const step of stepsToFinish(state.task, g.two)) state = g.play(state, step.slot, step.action, day);
    const result = reveals(g.view(state, 'a', day), g.two, [], g.content);
    // Meine Entscheidung über die frei getippte Antwort aus Kapitel 1 steht noch aus.
    expect(result.map((r) => [r.taskId, r.n, r.myVerdict])).toEqual([
      [choiceTwo.id, 2, 'none'],
      [textQuestion.id, 1, 'open'],
    ]);
  });

  it('eine offene Entscheidung über eine frei getippte Antwort aus dem alten Kapitel bleibt sichtbar, bis sie gefallen ist', () => {
    const g = twoChapters(textQuestion);
    const { state, day } = g.inChapterTwo();
    const view = g.view(state, 'a', day);
    expect(reveals(view, g.two, [], g.content)).toMatchObject([{ taskId: textQuestion.id, myVerdict: 'open' }]);
    // Unterwegs: noch sichtbar, wartet aber nicht mehr auf mich.
    const judge: ActionBody = { type: 'knowme.judge', taskId: textQuestion.id, counts: true };
    const sent = [{ ...judge, id: 'tasks-two-judge', at: `${day}T11:00:00.000Z` } as Action];
    expect(reveals(view, g.two, sent, g.content)).toMatchObject([{ myVerdict: 'sent' }]);

    // Der Server nimmt die Entscheidung für das alte Kapitel an; danach ist es eine gewöhnliche ältere Frage.
    const judged = g.play(state, 'a', judge, day);
    const after = g.view(judged, 'a', day);
    expect(after.past[0]!.done[0]!.progress).toMatchObject({ judged: ['a'] });
    expect(reveals(after, g.two, [], g.content)).toMatchObject([{ taskId: textQuestion.id, myVerdict: 'done' }]);
  });

  it('ohne Frage am Ende des alten Kapitels zeigt das neue nichts auf', () => {
    const g = twoChapters(choiceQuestion, puzzle);
    const { state, day } = g.inChapterTwo();
    expect(reveals(g.view(state, 'a', day), g.two, [], g.content)).toEqual([]);
  });
});

describe('Frageformate aufgedeckt', () => {
  const format = (kind: string): Task => FORMAT_QUESTIONS.find((q) => q.id.endsWith(`knowme-${kind}`))!;
  const submit = (taskId: string, own: KnowMeAnswer, guess: KnowMeAnswer): ActionBody => ({ type: 'knowme.submit', taskId, own, guess });

  it('Wer von uns: die Antworten stehen mit Namen da, "beide" als "Both of us"', () => {
    const who = format('who');
    const g = game(who, puzzle);
    let state = g.play(g.start(), 'a', submit(who.id, { kind: 'who', who: 'b' }, { kind: 'who', who: 'both' }));
    state = g.play(state, 'b', submit(who.id, { kind: 'who', who: 'both' }, { kind: 'who', who: 'a' }));
    expect(reveals(g.view(state, 'a'), g.chapter, [])).toMatchObject([
      { mine: { answer: 'Bao', theirGuess: 'Ada' }, theirs: { answer: 'Both of us', myGuess: 'Both of us' }, myHeart: true, theirHeart: false, myVerdict: 'none', places: null },
    ]);
  });

  it('Skala: der Wert von zehn', () => {
    const scale = format('scale');
    const g = game(scale, puzzle);
    let state = g.play(g.start(), 'a', submit(scale.id, { kind: 'scale', value: 3 }, { kind: 'scale', value: 9 }));
    state = g.play(state, 'b', submit(scale.id, { kind: 'scale', value: 8 }, { kind: 'scale', value: 5 }));
    expect(reveals(g.view(state, 'b'), g.chapter, [])).toMatchObject([
      { mine: { answer: '8 of 10', theirGuess: '9 of 10' }, theirs: { answer: '3 of 10', myGuess: '5 of 10' }, myHeart: false, theirHeart: true },
    ]);
  });

  it('Rangliste: die Dinge in ihrer Reihenfolge und wie viele Plätze stimmen – aus beiden Sichten', () => {
    const rank = format('rank');
    if (rank.type !== 'knowme' || rank.answer.kind !== 'rank') throw new Error('Rangliste erwartet');
    const items = rank.answer.items;
    const listed = (...order: number[]) => order.map((i) => items[i]).join(' › ');
    const g = game(rank, puzzle);
    // a: 2,0,1,3 und tippt 1,0,2,3 bei b (nur Platz 1 stimmt); b: 1,3,0,2 und tippt 0,2,1,3 bei a (Plätze 3 und 4 stimmen).
    // Verschiedene Zahlen auf beiden Seiten: Vertauschte mine/theirs fielen auf.
    let state = g.play(g.start(), 'a', submit(rank.id, { kind: 'rank', order: [2, 0, 1, 3] }, { kind: 'rank', order: [1, 0, 2, 3] }));
    state = g.play(state, 'b', submit(rank.id, { kind: 'rank', order: [1, 3, 0, 2] }, { kind: 'rank', order: [0, 2, 1, 3] }));
    expect(reveals(g.view(state, 'a'), g.chapter, [])).toEqual([
      expect.objectContaining({
        mine: { answer: listed(2, 0, 1, 3), theirGuess: listed(0, 2, 1, 3) },
        theirs: { answer: listed(1, 3, 0, 2), myGuess: listed(1, 0, 2, 3) },
        myHeart: true,
        theirHeart: false,
        places: { mine: 2, theirs: 1, of: 4 },
      }),
    ]);
    expect(reveals(g.view(state, 'b'), g.chapter, [])).toEqual([expect.objectContaining({ places: { mine: 1, theirs: 2, of: 4 }, myHeart: false, theirHeart: true })]);
  });

  it('Satz vollenden: frei getippt – die Entscheidung steht aus, bis sie gefallen ist', () => {
    const sentence = format('sentence');
    const g = game(sentence, puzzle);
    let state = g.play(g.start(), 'a', submit(sentence.id, { kind: 'text', text: 'coffee in bed' }, { kind: 'text', text: 'a walk' }));
    state = g.play(state, 'b', submit(sentence.id, { kind: 'text', text: 'a long walk' }, { kind: 'text', text: 'coffee' }));
    expect(reveals(g.view(state, 'a'), g.chapter, [])).toMatchObject([{ mine: { answer: 'coffee in bed' }, theirs: { answer: 'a long walk' }, myVerdict: 'open' }]);
    expect(todayWaits(g.view(state, 'a'), g.chapter, [])).toBe(true);
    state = g.play(state, 'a', { type: 'knowme.judge', taskId: sentence.id, counts: true });
    expect(reveals(g.view(state, 'a'), g.chapter, [])).toMatchObject([{ myVerdict: 'done', theirHeart: true }]);
  });
});

describe('Notiz oder Foto', () => {
  const [photoTask, noteTask] = SHARE_TASKS as [Task, Task];
  const shareSubmit = (taskId: string, text: string | null, photo: { id: string } | null): ActionBody => ({
    type: 'share.submit',
    taskId,
    text,
    photo: photo ? { id: photo.id, width: TEST_JPEG_SIZE.width, height: TEST_JPEG_SIZE.height, jpeg: TEST_JPEG } : null,
  });

  it('der Punkt am Reiter: bei beiden für jeden bis zur eigenen Abgabe, bei einem nur für ihn', () => {
    const both = game(photoTask, noteTask);
    const start = both.start();
    for (const you of ['a', 'b'] as const) expect(myStepOpen(today(both.view(start, you), both.chapter), you, [])).toBe(true);
    const half = both.play(start, 'a', shareSubmit(photoTask.id, null, { id: 'photo-dot-a-0001' }));
    expect(myStepOpen(today(both.view(half, 'a'), both.chapter), 'a', [])).toBe(false);
    expect(myStepOpen(today(both.view(half, 'b'), both.chapter), 'b', [])).toBe(true);
    // Unterwegs zählt als getan.
    const sent: Action[] = both.queued(shareSubmit(photoTask.id, null, { id: 'photo-dot-b-0001' }));
    expect(myStepOpen(today(both.view(half, 'b'), both.chapter), 'b', sent)).toBe(false);

    const one = game(noteTask, photoTask);
    const open = one.start();
    expect(myStepOpen(today(one.view(open, 'a'), one.chapter), 'a', [])).toBe(true);
    expect(myStepOpen(today(one.view(open, 'b'), one.chapter), 'b', [])).toBe(false);
    expect(todayWaits(one.view(open, 'b'), one.chapter, [])).toBe(false);
  });

  it('erledigt zeigt Today die Beiträge, der eigene zuerst – bis die nächste Aufgabe erledigt ist', () => {
    const g = game(photoTask, puzzle);
    let state = g.play(g.start(), 'a', shareSubmit(photoTask.id, 'The river', { id: 'photo-card-a-0001' }));
    // Vor dem Abschluss gibt es keine Karte.
    expect(lastShared(g.view(state, 'b'), { chapters: [g.chapter] })).toBeNull();
    state = g.play(state, 'b', shareSubmit(photoTask.id, null, { id: 'photo-card-b-0001' }));
    const forB = lastShared(g.view(state, 'b'), { chapters: [g.chapter] });
    expect(forB).toMatchObject({ taskId: photoTask.id, kind: 'photo', title: photoTask.type === 'share' ? photoTask.title : '' });
    expect(forB?.entries.map((e) => [e.slot, e.name, e.text, e.photo?.id])).toEqual([
      ['b', 'Bao', null, 'photo-card-b-0001'],
      ['a', 'Ada', 'The river', 'photo-card-a-0001'],
    ]);
    const next = g.finish(advance(state, { content: { ...full, chapters: [g.chapter] }, now: `${nextDay(DAY)}T11:00:00.000Z` }), nextDay(DAY));
    expect(lastShared(g.view(next, 'a', nextDay(nextDay(DAY))), { chapters: [g.chapter] })).toBeNull();
  });

  it('eine Aufgabe, die diese Version nicht kennt, ergibt keine Karte', () => {
    const g = game(noteTask, puzzle);
    const state = g.play(g.start(), 'a', shareSubmit(noteTask.id, 'A picnic', null));
    expect(lastShared(g.view(state, 'b'), { chapters: [g.chapter] })).toMatchObject({ entries: [{ slot: 'a', text: 'A picnic' }] });
    expect(lastShared(g.view(state, 'b'), { chapters: [] })).toBeNull();
  });
});
