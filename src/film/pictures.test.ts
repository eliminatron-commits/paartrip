// Jeder Film nennt ein Bild, das es gibt, und beide sind gleich lang. Sonst liefen Texte und Bild auseinander, oder es käme nur
// die ruhige Fassung – ohne dass es jemand merkt.
import { expect, it } from 'vitest';
import generated from '../../generated/content.json';
import generatedNext from '../../generated-next/content.json';
import type { Content } from '../../shared/content-schema.ts';
import { PICTURES } from './pictures.ts';

const films = [generated, generatedNext].flatMap((content) => (content as unknown as Content).chapters.flatMap((c) => c.films ?? []));

it('jeder Film der Inhalte hat ein Bild, und es ist so lang wie sein Drehbuch', async () => {
  expect(films.length).toBeGreaterThan(0);
  for (const { id, picture, seconds } of films) {
    expect(Object.keys(PICTURES), id).toContain(picture);
    const { DURATION, SHOTS } = await PICTURES[picture]!();
    expect(seconds, id).toBeCloseTo(DURATION, 6);
    expect(SHOTS.length, id).toBeGreaterThan(0);
  }
});
