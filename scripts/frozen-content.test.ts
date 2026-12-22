// Kapitel 1 und 2 hat das Paar schon gespielt. Ihre Inhalte bleiben genau, wie sie sind (feste Bedingung des Nutzers,
// 2026-12-22): kein Text, keine Zeichnung, keine id, keine Reihenfolge. Hier steht je Eintrag eine Prüfsumme; dass auch
// Regeln, Worker und Oberfläche sie weiter so zeigen, belegen shared/frozen-chapters.test.ts,
// worker/test/before-chapter3.test.ts und e2e/past-chapters.spec.ts.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Content } from '../shared/content-schema.ts';
import frozen from '../shared/fixtures/chapters-1-2.json';
import { fingerprint } from './fingerprint.ts';

it('Kapitel 1 und 2 sind Eintrag für Eintrag dieselben wie am 2026-12-22', () => {
  const { chapters } = JSON.parse(readFileSync('generated/content.json', 'utf8')) as Content;
  const [one, two] = chapters;
  expect([one?.number, two?.number]).toEqual([1, 2]);
  // Schlägt das fehl, hat sich etwas geändert, das das Paar schon erspielt hat. Nur wenn der Nutzer genau das will, wird
  // der genannte Eintrag in shared/fixtures/chapters-1-2.json von Hand nachgezogen.
  expect({ ...fingerprint(one!), ...fingerprint(two!) }).toEqual(frozen);
});

it('eine kleine Änderung fällt auf und wird beim Namen genannt', () => {
  const { chapters } = JSON.parse(readFileSync('generated/content.json', 'utf8')) as Content;
  const one = structuredClone(chapters[0]!);
  one.story[2]!.title += '!';
  one.pieces.reverse();
  const now = fingerprint(one);
  const changed = Object.keys(now).filter((key) => now[key] !== (frozen as Record<string, string>)[key]);
  expect(changed).toEqual([`1/story/${one.story[2]!.id}`, '1/pieces (Reihenfolge)']);
});
