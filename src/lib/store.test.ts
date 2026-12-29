// Die Sicht, die eine frühere Version der App in IndexedDB abgelegt hat, startet die neue App.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import before from '../../shared/fixtures/view-before-phase7-a.json';
import type { HouseView } from '../../shared/model.ts';
import { buildDeviceFile, parseDeviceFile } from './device-file.ts';
import { type CachedView, DEFAULT_SETTINGS, openStore, upgradeCachedView } from './store.ts';

/** Genau die Form, die vor Phase 7 gespeichert wurde: weder `past` noch `chapter` an den Gutscheinen. */
const old = () => structuredClone(before) as unknown as CachedView;

describe('Sicht aus einer früheren Version der App', () => {
  it('die Fixture hat wirklich die alte Form', () => {
    const view = old();
    expect(view).not.toHaveProperty('past');
    expect(view.coupons.length).toBeGreaterThan(0);
    for (const coupon of view.coupons) expect(coupon).not.toHaveProperty('chapter');
  });

  it('upgradeCachedView: keine abgeschlossenen Kapitel, jeder Gutschein gehört zum laufenden', () => {
    const view = old();
    const upgraded = upgradeCachedView(view);
    expect(upgraded.past).toEqual([]);
    expect(upgraded.coupons).toHaveLength(view.coupons.length);
    for (const coupon of upgraded.coupons) expect(coupon.chapter).toBe(view.chapter);
    // Alles andere bleibt, wie es war.
    expect({ ...upgraded, past: undefined, coupons: undefined }).toEqual({ ...view, past: undefined, coupons: undefined });
    expect(upgraded.coupons.map(({ chapter: _chapter, ...rest }) => rest)).toEqual(view.coupons);
  });

  it('eine Sicht von heute bleibt unverändert, auch mit abgeschlossenen Kapiteln', () => {
    const today: HouseView = {
      ...upgradeCachedView(old()),
      chapter: 2,
      past: [{ number: 1, startedAt: '2026-11-14T11:00:00.000Z', endedAt: '2027-01-04T11:00:00.000Z', done: [], placements: [], milestones: [] }],
    };
    today.coupons = today.coupons.map((c, i) => ({ ...c, chapter: i % 2 === 0 ? 1 : 2 }));
    expect(upgradeCachedView(today as unknown as CachedView)).toEqual(today);
  });

  it('der lokale Speicher liefert die gespeicherte alte Sicht in der neuen Form', async () => {
    const factory = new IDBFactory();
    const store = await openStore('upgrade-test', factory);
    const device = { token: 'x'.repeat(30), houseId: before.houseId, slot: 'a' as const };
    // Wie vor Phase 7: die Sicht ohne Umweg über die neue Form hineinlegen.
    await store.enter(device, old() as unknown as HouseView);
    const loaded = await store.load();
    expect(loaded.view?.past).toEqual([]);
    for (const coupon of loaded.view!.coupons) expect(coupon.chapter).toBe(before.chapter);
  });

  it('eine Sicherungsdatei mit alter Sicht wird beim Import auf die neue Form gebracht', () => {
    const device = { token: 'x'.repeat(30), houseId: before.houseId, slot: 'a' as const };
    const file = buildDeviceFile({ device, view: old() as unknown as HouseView, queue: [], settings: { ...DEFAULT_SETTINGS } }, new Date('2026-12-01T10:00:00Z'));
    const { stored } = parseDeviceFile(JSON.stringify(file));
    expect(stored.view?.past).toEqual([]);
    for (const coupon of stored.view!.coupons) expect(coupon.chapter).toBe(before.chapter);
  });
});

describe('Einstellungen aus einer früheren Version der App', () => {
  it('ohne Merker für Postkarten (vor Phase 10) startet die App mit einer leeren Liste', async () => {
    const store = await openStore('settings-test', new IDBFactory());
    const { postcardsSeen: _gone, ...before10 } = DEFAULT_SETTINGS;
    await store.saveSettings({ ...before10, music: false } as never);
    const { settings } = await store.load();
    expect(settings.postcardsSeen).toEqual([]);
    expect(settings.music).toBe(false);
  });

  it('ohne Merker für Begegnungen im Hafen (vor der Seereise) beginnt die App mit einer leeren Liste und behält alles andere', async () => {
    const store = await openStore('settings-test-meetings', new IDBFactory());
    const { meetingsSeen: _gone, ...before } = DEFAULT_SETTINGS;
    await store.saveSettings({ ...before, postcardsSeen: ['house-1:2:hamburg'], openingsSeen: ['house-1:2'] } as never);
    const { settings } = await store.load();
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, postcardsSeen: ['house-1:2:hamburg'], openingsSeen: ['house-1:2'] });
  });

  it('ohne Merker für den Auftakt beginnt die App mit einer leeren Liste und behält alles andere – auch mitten in Kapitel 2', async () => {
    const store = await openStore('settings-test-opening', new IDBFactory());
    const { openingsSeen: _gone, ...before } = DEFAULT_SETTINGS;
    await store.saveSettings({ ...before, sound: false, postcardsSeen: ['house-1:2:hamburg'] } as never);
    const { settings } = await store.load();
    expect(settings.openingsSeen).toEqual([]);
    expect(settings.postcardsSeen).toEqual(['house-1:2:hamburg']);
    expect(settings.sound).toBe(false);
  });

  it('ohne Merker für Filme (vor Kapitel 3) gilt keiner als abgebrochen, und alles andere bleibt', async () => {
    const store = await openStore('settings-test-film', new IDBFactory());
    const { filmsShown: _shown, filmsSeen: _seen, filmTries: _tries, filmReport: _report, ...before } = DEFAULT_SETTINGS;
    await store.saveSettings({ ...before, music: false, openingsSeen: ['house-1:2'] } as never);
    const { settings } = await store.load();
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, music: false, openingsSeen: ['house-1:2'] });
  });
});
