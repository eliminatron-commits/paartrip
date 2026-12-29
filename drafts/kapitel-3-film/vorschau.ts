// Vorschau eines Films außerhalb der App, für das Aufnahmegerät (aufnahme.mjs): dasselbe Bild und dieselben Texte wie im
// Abspieler, ohne Geste und Ton. Der Film selbst liegt in src/film/.
import { captionLook, darknessAt, pageAt, smooth } from '../../src/film/film.ts';
import { createFilm, DURATION, SHOTS } from '../../src/film/casting-off/film.js';
import testFilm from '../../scripts/test-film.json';
import { filmFileSchema } from '../../shared/film-script.ts';

const SCRIPT = filmFileSchema.parse(testFilm);
const canvas = document.querySelector('canvas')!;
const fade = document.getElementById('fade')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const texts = SCRIPT.captions.map((caption) => {
  const element = document.createElement('div');
  element.className = `t ${caption.kind}`;
  element.innerHTML = caption.lines.map((line) => `<span>${line}</span>`).join('');
  document.body.append(element);
  return { caption, element };
});

async function start() {
  const film = await createFilm(canvas, { keep: true });
  await document.fonts.load("500 30px 'Fraunces Variable'");
  const place = () => {
    film.resize(innerWidth, innerHeight, 1.5);
    const scale = film.titleScale();
    const [title, sub] = texts.slice(-2).map(({ element }) => element) as [HTMLElement, HTMLElement];
    title.style.fontSize = `${46 * scale}px`;
    sub.style.fontSize = `${Math.max(12, 21 * scale)}px`;
    title.style.top = `${innerHeight / 2 + 94 * scale}px`;
    sub.style.top = `${innerHeight / 2 + 94 * scale + title.offsetHeight + 10 * scale}px`;
  };
  place();
  addEventListener('resize', place);
  const renderAt = (time: number) => {
    const t = Math.min(DURATION, Math.max(0, time));
    if (calm) film.renderStill(SCRIPT.pages[pageAt(SCRIPT, t)]!.still);
    else film.renderAt(t);
    fade.style.opacity = String(calm ? 1 - smooth(0, 1.2, t) : darknessAt(t));
    for (const { caption, element } of texts) {
      const { opacity, rise } = captionLook(caption, t);
      element.style.opacity = String(opacity);
      element.style.transform = `translateY(${rise}px)`;
    }
  };
  if (!new URLSearchParams(location.search).has('capture')) {
    let from = performance.now();
    addEventListener('pointerdown', () => (from = performance.now()));
    const loop = (now: number) => {
      renderAt((now - from) / 1000);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  return { gl: film.gl, renderAt, picture: film };
}

const ready = start();
const film: Record<string, unknown> = { duration: DURATION, shots: SHOTS, ready };
void ready.then((running) => Object.assign(film, running));
(window as unknown as { film: unknown }).film = film;
