// Das Boot, wie Home es zeigt: Größe, Baustelle, Plätze und Begegnungen – gespielt mit der Test-Seereise. Ihre Größen beginnen
// mit den Aufgaben 1, 5 und 11, gebaut wird an Aufgabe 4 und an den Aufgaben 8, 9 und 10.
import { describe, expect, it } from 'vitest';
import { sail, VOYAGE } from '../../scripts/voyage-journey.ts';
import { BOAT_VIEWS } from '../../shared/boat.ts';
import { boatScene, hasBoat, meetingAt, meetingKey, meetingOffer } from './boat.ts';
import { legsOf, type TripRecord } from './trip.ts';

const g = sail();
/** Die Sicht an jedem Tag der Reise; views[n]: Aufgabe n ist offen. */
const views = [null, ...VOYAGE.taskOrder.map((_, i) => g.openTask(i + 1).view())];
const last = g.openTask(VOYAGE.taskOrder.length + 1).view();
const ended: TripRecord = { done: last.done, milestones: last.milestones, ended: true };
const sceneAt = (n: number) => boatScene(views[n]!, VOYAGE);
const days = VOYAGE.taskOrder.map((_, i) => i + 1);
const [carpenter, shipwright] = VOYAGE.boat.yards;

describe('Größe', () => {
  it('ein, zwei, dann drei Bildschirme breit; in der Werft liegt das geteilte Boot schon so lang da, wie es wird', () => {
    expect(days.map((n) => sceneAt(n).width)).toEqual([400, 400, 400, 800, 800, 800, 800, 800, 800, 1200, 1200, 1200]);
    // Im Hafen einer Werft ist daneben schon Platz für das Neue.
    expect(days.map((n) => sceneAt(n).world)).toEqual([400, 400, 400, 800, 800, 800, 800, 1200, 1200, 1200, 1200, 1200]);
  });

  it('beide Ansichten sind immer gleich groß, jede hat ihre Luke, und jeder Platz liegt im Bild', () => {
    for (const n of days) {
      const { sides, width, height } = sceneAt(n);
      for (const view of BOAT_VIEWS) {
        expect(sides[view].room.art.viewBox, `${view}, Aufgabe ${n}`).toBe(`0 0 ${width} ${height}`);
        expect(sides[view].hatch, `${view}, Aufgabe ${n}`).not.toBeNull();
        for (const spot of sides[view].room.spots) {
          expect(spot.x - spot.size / 2, spot.id).toBeGreaterThanOrEqual(0);
          expect(spot.x + spot.size / 2, spot.id).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  it('kein Platz geht je verloren: Was einmal dazugehört, bleibt an seinem Rumpfteil', () => {
    const spotsAt = (n: number) => new Map(BOAT_VIEWS.flatMap((view) => sceneAt(n).sides[view].room.spots.map((spot) => [spot.id, { ...spot, view }] as const)));
    for (const n of days.slice(1)) {
      const [before, now] = [spotsAt(n - 1), spotsAt(n)];
      for (const [id, spot] of before) expect(now.get(id), `${id} an Aufgabe ${n}`).toMatchObject({ kind: spot.kind, y: spot.y, size: spot.size, view: spot.view });
    }
    const all = VOYAGE.rooms.flatMap((room) => room.spots.map((spot) => spot.id));
    expect([...spotsAt(12).keys()].sort()).toEqual(all.sort());
  });

  it('ein Platz heißt nach seinem Rumpfteil', () => {
    const { where } = sceneAt(12).sides.below;
    expect(where.get('t5-saloon-shelf-1')).toEqual({ room: 'Saloon', spot: 'shelf 1' });
  });
});

describe('Baustelle', () => {
  it('kommt mit jeder Aufgabe am Halt der Werft einen Schritt weiter, sonst ist keine da', () => {
    expect(days.map((n) => sceneAt(n).site?.step.from ?? null)).toEqual([null, null, null, 4, null, null, null, 8, 9, 10, null, null]);
    expect(sceneAt(4).site?.yard.id).toBe(carpenter!.id);
    expect(sceneAt(9).site?.yard.id).toBe(shipwright!.id);
  });

  it('das Boot verlässt den Hafen nie: Es liegt am Steg, nicht auf See, und höchstens eine Handbreit höher', () => {
    for (const n of days) {
      const { site, sea, leg } = sceneAt(n);
      if (!site) continue;
      expect(sea).toBe(false);
      expect(n).toBeGreaterThan(leg!.first);
      expect(site.step.lift ?? 0).toBeLessThanOrEqual(30);
    }
  });

  it('geteilt steht kein Mast, sonst immer der zu dieser Größe', () => {
    const rig = (id: string) => VOYAGE.boat.rigs.find((r) => r.id === id)!.art.body;
    const deck = (n: number) => sceneAt(n).sides.deck.room.art.body;
    for (const n of [1, 3]) expect(deck(n)).toContain(rig('small'));
    for (const n of [5, 7]) expect(deck(n)).toContain(rig('long'));
    for (const n of [8, 9]) expect(deck(n)).toContain(rig('furled-long'));
    for (const n of [11, 12]) expect(deck(n)).toContain(rig('yacht'));
    for (const n of [4, 10]) for (const { art } of VOYAGE.boat.rigs) expect(deck(n)).not.toContain(art.body);
  });

  it('nach dem Ende der Reise liegt das fertige Boot am letzten Halt, ohne Baustelle', () => {
    const scene = boatScene(ended, VOYAGE);
    expect(scene).toMatchObject({ width: 1200, world: 1200, sea: false, site: null });
    expect(scene.leg?.index).toBe(VOYAGE.route.stops.length - 1);
  });

  it('vor der ersten Aufgabe ist es das kleine Boot am ersten Halt', () => {
    expect(boatScene({ done: [], milestones: [], task: null }, VOYAGE)).toMatchObject({ width: 400, sea: false, site: null, leg: { index: 0 } });
  });
});

describe('Begegnung im Hafen', () => {
  const legs = legsOf(VOYAGE);
  const inJournal = (record: TripRecord) => legs.map((leg) => meetingAt(record, VOYAGE, leg)?.id ?? null);

  it('kommt mit dem ersten Schritt der Baustelle und bleibt dann auf der Seite dieses Halts', () => {
    expect(inJournal(views[3]!)).toEqual([null, null, null, null, null]);
    expect(inJournal(views[4]!)).toEqual([null, 'carpenter', null, null, null]);
    expect(inJournal(views[7]!)).toEqual([null, 'carpenter', null, null, null]);
    expect(inJournal(views[8]!)).toEqual([null, 'carpenter', null, 'shipwright', null]);
    expect(inJournal(ended)).toEqual([null, 'carpenter', null, 'shipwright', null]);
  });

  it('Home weist nur an diesem Halt darauf hin, und nur, bis dieses Gerät sie gelesen hat', () => {
    const offer = (n: number, seen: string[] = []) => meetingOffer(views[n]!, VOYAGE, seen)?.id ?? null;
    expect(days.map((n) => offer(n))).toEqual([null, null, null, 'carpenter', null, null, null, 'shipwright', 'shipwright', 'shipwright', null, null]);
    const read = meetingKey(views[4]!, VOYAGE, carpenter!);
    expect(offer(4, [read])).toBeNull();
    expect(offer(8, [read])).toBe('shipwright');
    // Je Haus und Kapitel ein eigener Merker.
    expect(meetingKey({ houseId: 'other' }, VOYAGE, carpenter!)).not.toBe(read);
    expect(meetingKey(views[4]!, { number: 9 }, carpenter!)).not.toBe(read);
  });

  it('ohne Boot gibt es keine', () => {
    const { boat: _gone, ...land } = VOYAGE;
    expect(hasBoat(land)).toBe(false);
    expect(meetingAt(views[4]!, land, legs[1]!)).toBeNull();
  });
});
