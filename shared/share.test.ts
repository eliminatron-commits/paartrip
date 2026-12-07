// Notiz- und Foto-Aufgaben (Phase 9): Regeln, Sicht und Größe des Stands. Die Aufgaben sind die des
// Testkapitels (scripts/test-chapter.ts), hier als einzige Aufgabe eines Kapitels, das sonst Kapitel 1 ist.
import { describe, expect, it } from 'vitest';
import generated from '../generated/content-rules.json';
import { SHARE_TASKS } from '../scripts/test-chapter.ts';
import type { ActionBody, PhotoUpload } from './actions.ts';
import { finishingSteps, TEST_JPEG } from './autoplay.ts';
import type { RulesContent, ShareTask } from './content-schema.ts';
import { LIMITS } from './limits.ts';
import type { HouseState, Slot } from './model.ts';
import { advance, announceTask, applyAction, createHouse, hasActed, joinHouse, type RuleContext } from './rules.ts';
import { base64Bytes, chunks, looksLikeJpeg, PHOTO_CHUNK_CHARS, PHOTO_MAX_SIDE, photoIdsOf, visiblePhotoIds } from './share.ts';
import { largestHouse } from './state-size.ts';
import { deriveView } from './view.ts';

const base = generated as unknown as RulesContent;
const DAY = '2027-01-04';
const NOW = `${DAY}T11:00:00.000Z`;
const [PHOTO, NOTE] = SHARE_TASKS as [ShareTask, ShareTask];
const photoUpload = (id: string, patch: Partial<PhotoUpload> = {}): PhotoUpload => ({ id, width: 8, height: 6, jpeg: TEST_JPEG, ...patch });

/** Ein Haus, dessen laufende Aufgabe `spec` ist; davor optional schon erledigte Aufgaben. */
function withTask(spec: ShareTask, before: ShareTask[] = []) {
  const tasks = [...before, spec];
  const chapter = { ...base.chapters[0]!, taskOrder: tasks.map((t) => t.id), tasks };
  const content: RulesContent = { ...base, chapters: [chapter] };
  const ctx = (day = DAY): RuleContext => ({ content, now: `${day}T11:00:00.000Z` });
  let n = 0;
  const act = (s: HouseState, slot: Slot, body: ActionBody, day = DAY) => applyAction(s, slot, { ...body, id: `share-action-${String(++n).padStart(4, '0')}`, at: NOW } as never, ctx(day));
  let state = advance(joinHouse(createHouse('house-s', 'Ada', ctx()), 'Bao', ctx())!, ctx());
  let day = DAY;
  for (const earlier of before) {
    for (const step of finishingSteps(earlier.id, chapter)) {
      const applied = act(state, step.slot, step.action, day);
      expect(applied.result.outcome).toBe('applied');
      state = applied.state;
    }
    day = `2027-01-${String(Number(day.slice(-2)) + 1).padStart(2, '0')}`;
    state = advance(state, ctx(day));
  }
  expect(state.task?.taskId).toBe(spec.id);
  const view = (s: HouseState, you: Slot) => deriveView(s, you, { ...ctx(day), pairingCode: 'ABCD2345' });
  return { state, act: (s: HouseState, slot: Slot, body: ActionBody) => act(s, slot, body, day), view, ctx: ctx(day), chapter };
}

const submit = (taskId: string, text: string | null, photo: PhotoUpload | null): ActionBody => ({ type: 'share.submit', taskId, text, photo });

describe('Foto-Aufgabe für beide', () => {
  it('die erste Abgabe meldet "partner_done", die zweite schließt ab – mit Bauzug', () => {
    const g = withTask(PHOTO);
    const first = g.act(g.state, 'a', submit(PHOTO.id, 'Clouds over the river', photoUpload('photo-a-0001')));
    expect(first.result.outcome).toBe('applied');
    expect(first.effects).toEqual([{ to: 'b', kind: 'partner_done' }]);
    expect(first.state.task?.completedAt).toBeNull();
    const second = g.act(first.state, 'b', submit(PHOTO.id, null, photoUpload('photo-b-0001')));
    expect(second.result.outcome).toBe('applied');
    expect(second.state.task?.completedAt).not.toBeNull();
    expect(second.state.done.at(-1)?.progress).toEqual({
      type: 'share',
      contributors: ['a', 'b'],
      entries: {
        a: { text: 'Clouds over the river', photo: { id: 'photo-a-0001', width: 8, height: 6 }, at: g.ctx.now },
        b: { text: null, photo: { id: 'photo-b-0001', width: 8, height: 6 }, at: g.ctx.now },
      },
    });
    expect(second.state.buildTurns).toHaveLength(1);
  });

  it('das Bild selbst steht nie im Stand, nur sein Verweis', () => {
    const g = withTask(PHOTO);
    const after = g.act(g.state, 'a', submit(PHOTO.id, null, photoUpload('photo-a-0002'))).state;
    expect(JSON.stringify(after)).not.toContain(TEST_JPEG.slice(0, 40));
    expect(photoIdsOf(after)).toEqual(new Set(['photo-a-0002']));
  });

  it('abgeschickt ist endgültig: eine zweite Abgabe ist "stale"', () => {
    const g = withTask(PHOTO);
    const once = g.act(g.state, 'a', submit(PHOTO.id, null, photoUpload('photo-a-0003'))).state;
    const again = g.act(once, 'a', submit(PHOTO.id, 'Better one', photoUpload('photo-a-0004')));
    expect(again.result).toMatchObject({ outcome: 'rejected', reason: 'stale' });
    expect(again.state).toBe(once);
  });

  it('was nicht passt, wird abgelehnt und ändert nichts', () => {
    const g = withTask(PHOTO);
    const wrong: [string, ActionBody][] = [
      ['ohne Foto', submit(PHOTO.id, 'Only words', null)],
      ['Bildunterschrift zu lang', submit(PHOTO.id, 'x'.repeat(LIMITS.captionLength + 1), photoUpload('photo-a-0005'))],
      ['Breite 0', submit(PHOTO.id, null, photoUpload('photo-a-0006', { width: 0 }))],
      ['zu breit', submit(PHOTO.id, null, photoUpload('photo-a-0007', { width: PHOTO_MAX_SIDE + 1 }))],
      ['kein JPEG', submit(PHOTO.id, null, photoUpload('photo-a-0008', { jpeg: 'iVBORw0KGgo=' }))],
      ['zu groß', submit(PHOTO.id, null, photoUpload('photo-a-0009', { jpeg: `/9j/${'A'.repeat(LIMITS.photoChars)}` }))],
    ];
    for (const [what, body] of wrong) {
      const result = g.act(g.state, 'a', body);
      expect(result.result, what).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
      expect(result.state, what).toBe(g.state);
    }
    // Eine Bildunterschrift genau in Höchstlänge geht.
    expect(g.act(g.state, 'a', submit(PHOTO.id, 'x'.repeat(LIMITS.captionLength), photoUpload('photo-a-0010'))).result.outcome).toBe('applied');
  });

  it('eine Foto-id gibt es nur einmal – auch über Aufgaben hinweg', () => {
    const g = withTask(PHOTO);
    const a = g.act(g.state, 'a', submit(PHOTO.id, null, photoUpload('photo-same-0001'))).state;
    expect(g.act(a, 'b', submit(PHOTO.id, null, photoUpload('photo-same-0001'))).result).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
  });

  it('eine Foto-id einer erledigten Aufgabe oder eines früheren Kapitels ist vergeben', () => {
    const second: ShareTask = { ...PHOTO, id: `${PHOTO.id}-again` };
    // Die erste Foto-Aufgabe ist über finishingSteps erledigt; deren Foto-ids folgen ${taskId}-${slot}.
    const g = withTask(second, [PHOTO]);
    const doneIds = photoIdsOf(g.state);
    expect(doneIds).toEqual(new Set([`${PHOTO.id}-a`, `${PHOTO.id}-b`]));
    expect(g.act(g.state, 'a', submit(second.id, null, photoUpload(`${PHOTO.id}-a`))).result).toMatchObject({ outcome: 'rejected', reason: 'invalid' });

    // Dasselbe für ein abgeschlossenes Kapitel: Die erledigten Aufgaben wandern unverändert nach past.
    const moved: HouseState = { ...g.state, done: [], past: [{ number: 0, startedAt: g.ctx.now, endedAt: g.ctx.now, done: g.state.done, buildTurns: [], placements: [], milestones: [] }] };
    expect(photoIdsOf(moved)).toEqual(doneIds);
    expect(g.act(moved, 'b', submit(second.id, null, photoUpload(`${PHOTO.id}-b`))).result).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
    // Die Sicht nennt Fotos früherer Kapitel weiter – beide dürfen sie abrufen.
    for (const you of ['a', 'b'] as const) expect(visiblePhotoIds(g.view(moved, you))).toEqual(doneIds);
    expect(g.act(moved, 'a', submit(second.id, null, photoUpload('photo-fresh-0001'))).result.outcome).toBe('applied');
  });

  it('vor dem Abschluss erfährt der andere nur, dass abgegeben wurde – kein Text, keine Foto-id', () => {
    const g = withTask(PHOTO);
    const after = g.act(g.state, 'a', submit(PHOTO.id, 'Secret caption words', photoUpload('photo-hidden-0001'))).state;
    const forB = g.view(after, 'b');
    expect(forB.task?.progress).toEqual({ type: 'share', contributors: ['a', 'b'], mine: null, theirsSubmitted: true, theirs: null });
    expect(JSON.stringify(forB)).not.toContain('Secret caption words');
    expect(JSON.stringify(forB)).not.toContain('photo-hidden-0001');
    expect(visiblePhotoIds(forB)).toEqual(new Set());
    // a sieht den eigenen Beitrag.
    expect(visiblePhotoIds(g.view(after, 'a'))).toEqual(new Set(['photo-hidden-0001']));

    const done = g.act(after, 'b', submit(PHOTO.id, null, photoUpload('photo-shown-0001'))).state;
    for (const you of ['a', 'b'] as const) {
      expect(visiblePhotoIds(g.view(done, you))).toEqual(new Set(['photo-hidden-0001', 'photo-shown-0001']));
      expect(g.view(done, you).done.at(-1)?.progress).toMatchObject({ type: 'share', entries: { a: { text: 'Secret caption words' } } });
    }
  });
});

describe('Notiz für einen', () => {
  it('nur a gibt ab; das schließt die Aufgabe, und b sieht die Notiz sofort', () => {
    const g = withTask(NOTE);
    expect(g.act(g.state, 'b', submit(NOTE.id, 'Me too', null)).result).toMatchObject({ outcome: 'rejected', reason: 'forbidden' });
    const done = g.act(g.state, 'a', submit(NOTE.id, '  A picnic by the lake  ', null));
    expect(done.result.outcome).toBe('applied');
    expect(done.state.task?.completedAt).not.toBeNull();
    expect(g.view(done.state, 'b').task?.progress).toEqual({ type: 'share', contributors: ['a'], mine: null, theirsSubmitted: true, theirs: { text: 'A picnic by the lake', photo: null, at: g.ctx.now } });
  });

  it('eine Notiz braucht Text, darf kein Foto haben und nicht zu lang sein', () => {
    const g = withTask(NOTE);
    for (const body of [submit(NOTE.id, '   ', null), submit(NOTE.id, null, null), submit(NOTE.id, 'With a photo', photoUpload('photo-note-0001')), submit(NOTE.id, 'x'.repeat(LIMITS.noteLength + 1), null)]) {
      expect(g.act(g.state, 'a', body).result, JSON.stringify(body).slice(0, 80)).toMatchObject({ outcome: 'rejected', reason: 'invalid' });
    }
    expect(g.act(g.state, 'a', submit(NOTE.id, 'x'.repeat(LIMITS.noteLength), null)).result.outcome).toBe('applied');
  });

  it('wer nicht beiträgt, hat nichts offen: kein "new_task", kein Schritt beim Durchspielen', () => {
    const g = withTask(NOTE);
    const progress = g.state.task!.progress;
    expect(hasActed(progress, 'b')).toBe(true);
    expect(hasActed(progress, 'a')).toBe(false);
    expect(announceTask(g.state, g.ctx)).toEqual([{ to: 'a', kind: 'new_task' }]);
    expect(finishingSteps(NOTE.id, g.chapter).map((s) => s.slot)).toEqual(['a']);
  });

  it('eine Abgabe zu einer Aufgabe, die nicht mehr dran ist, ist "stale"', () => {
    const g = withTask(NOTE, [PHOTO]);
    expect(g.act(g.state, 'a', submit(PHOTO.id, null, photoUpload('photo-late-0001'))).result).toMatchObject({ outcome: 'rejected', reason: 'stale' });
  });
});

describe('Fotos in D1 und die Größe des Stands', () => {
  it('ein Foto zerfällt in Stücke unter 100 KB, die zusammen wieder das Foto ergeben', () => {
    const photo = `/9j/${'Q'.repeat(LIMITS.photoChars - 4)}`;
    expect(looksLikeJpeg(photo)).toBe(true);
    const parts = chunks(photo);
    expect(parts).toHaveLength(Math.ceil(photo.length / PHOTO_CHUNK_CHARS));
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThan(100_000);
    expect(parts.join('')).toBe(photo);
    expect(base64Bytes(TEST_JPEG)).toBe(atob(TEST_JPEG).length);
  });

  it('der größtmögliche Stand zweier Kapitel bleibt weit unter der Grenze eines gebundenen Werts in D1', () => {
    // D1: höchstens 2 MB je Wert; die 100-KB-Grenze gilt dem SQL-Text (lokal nachgeprüft: ein gebundener Wert von
    // 500 KB geht, ein SQL-Text von 150 KB nicht). Der Stand wird als ein Wert gebunden. Gerechnet mit dem
    // ungünstigsten Zeichen (3 Bytes in UTF-8, etwa ữ) in jedem Text in Höchstlänge – mit Reserve für spätere Kapitel.
    const bytes = new TextEncoder().encode(JSON.stringify(largestHouse('ữ'))).length;
    expect(bytes).toBeLessThan(1_000_000);
  });
});
