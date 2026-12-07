// Sicherungsdatei: Eine wartende Aktion mit Foto übersteht Export und Import.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Action } from '../../shared/actions.ts';
import { TEST_JPEG } from '../../shared/autoplay.ts';
import before from '../../shared/fixtures/view-before-phase7-a.json';
import type { HouseView } from '../../shared/model.ts';
import { buildDeviceFile, parseDeviceFile } from './device-file.ts';
import { DEFAULT_SETTINGS, openStore } from './store.ts';

const device = { token: 'x'.repeat(30), houseId: before.houseId, slot: 'a' as const };
const view = () => structuredClone(before) as unknown as HouseView;
const exportedAt = new Date('2026-12-07T10:00:00Z');

const photoAction: Action = {
  id: 'action-photo-0001',
  at: '2026-12-07T09:00:00.000Z',
  type: 'share.submit',
  taskId: 'share-photo-1',
  text: 'A caption',
  photo: { id: 'photo-0001', width: 8, height: 6, jpeg: TEST_JPEG },
};
const noteAction: Action = { id: 'action-note-0001', at: '2026-12-07T09:01:00.000Z', type: 'share.submit', taskId: 'share-note-1', text: 'A note', photo: null };
const depositAction: Action = { id: 'action-gift-0001', at: '2026-12-07T09:02:00.000Z', type: 'coupon.deposit', text: 'A gift' };

describe('wartende Aktionen mit Foto in der Sicherungsdatei', () => {
  it('Export und Import: Foto, Notiz und die übrigen Aktionen bleiben in ihrer Reihenfolge erhalten, nichts fällt weg', () => {
    const queue = [depositAction, photoAction, noteAction];
    const file = buildDeviceFile({ device, view: view(), queue, settings: { ...DEFAULT_SETTINGS } }, exportedAt);
    const { stored, dropped } = parseDeviceFile(JSON.stringify(file));
    expect(dropped).toBe(0);
    expect(stored.queue).toEqual(queue);
    // Das Bild ist vollständig zurück, nicht verkürzt.
    expect(stored.queue[1]).toMatchObject({ photo: { jpeg: TEST_JPEG } });
  });

  it('ein Foto, das nicht mehr zum Schema passt, fällt allein weg und wird gezählt', () => {
    const broken = { ...photoAction, photo: { ...photoAction.photo, jpeg: 'iVBORw0KGgo=' } };
    const file = { ...buildDeviceFile({ device, view: view(), queue: [], settings: { ...DEFAULT_SETTINGS } }, exportedAt), queue: [depositAction, broken, noteAction] };
    const { stored, dropped } = parseDeviceFile(JSON.stringify(file));
    expect(dropped).toBe(1);
    expect(stored.queue).toEqual([depositAction, noteAction]);
  });

  it('das Foto überlebt auch die Warteschlange in IndexedDB bis zum Export', async () => {
    const store = await openStore('device-file-photo', new IDBFactory());
    await store.enter(device, view());
    await store.enqueue(photoAction);
    const stored = await store.load();
    const { stored: imported } = parseDeviceFile(JSON.stringify(buildDeviceFile(stored, exportedAt)));
    expect(imported.queue).toEqual([photoAction]);
  });
});
