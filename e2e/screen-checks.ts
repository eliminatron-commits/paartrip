// Die beiden Prüfungen der Sichtprüfung (siehe e2e/screens.spec.ts) für Tests, die einen einzelnen Bildschirm prüfen:
// Nichts Bedienbares und kein Text liegt in den Rändern der Safe Area, jedes Tap-Ziel ist groß genug.
import { expect, type Page } from '@playwright/test';
import { SAFE_AREA, type SafeArea } from './phones.ts';

/** Mindestgröße für Tap-Ziele (--tap in src/app.css). */
const TAP = 44;
const CONTROLS = 'button, a[href], input, textarea, select, [role="radio"], [role="switch"]';

/** Was liegt in den Rändern? Abgetastet wird, was an jedem Punkt tatsächlich oben liegt. */
export async function inSafeAreas(page: Page, area: SafeArea): Promise<string[]> {
  return page.evaluate(
    ({ area, controls }) => {
      const found = new Set<string>();
      const probe = (x: number, y: number, zone: string) => {
        const element = document.elementFromPoint(x, y);
        if (!element) return;
        const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '');
        if (element.closest(controls) || hasText) {
          found.add(`${zone}: <${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}"> ${(element.textContent ?? '').trim().slice(0, 40)}`);
        }
      };
      const { innerWidth: width, innerHeight: height } = window;
      for (let x = 3; x < width; x += 8) {
        for (let y = 1; y < area.top; y += 4) probe(x, y, 'oben');
        for (let y = height - area.bottom + 1; y < height; y += 4) probe(x, y, 'unten');
      }
      for (let y = 3; y < height; y += 8) {
        for (let x = 1; x < area.left; x += 4) probe(x, y, 'links');
        for (let x = width - area.right + 1; x < width; x += 4) probe(x, y, 'rechts');
      }
      return [...found];
    },
    { area, controls: CONTROLS },
  );
}

/** Bedienelemente, die kleiner sind als ein Tap-Ziel sein darf. */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ min, controls }) => {
      const small: string[] = [];
      for (const element of document.querySelectorAll<HTMLElement>(controls)) {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        // Nicht dargestellt oder nicht antippbar (das unsichtbare Dateifeld hinter dem Knopf "Restore").
        if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.pointerEvents === 'none') continue;
        if (box.width < min - 0.5 || box.height < min - 0.5) {
          small.push(`${Math.round(box.width)}×${Math.round(box.height)} <${element.tagName.toLowerCase()}> ${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}`);
        }
      }
      return small;
    },
    { min: TAP, controls: CONTROLS },
  );
}

/** Screenshot nach `screenshots/<name>.png` plus beide Prüfungen für den Bildschirm, wie er gerade ist. */
export async function checkScreen(page: Page, name: string, area: SafeArea = SAFE_AREA): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  // Ein eben geöffneter Bildschirm blendet noch auf (arrive): erst das fertige Bild prüfen.
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll('main > .screen')].flatMap((screen) => screen.getAnimations().map((animation) => animation.finished.catch(() => undefined)))),
  );
  await page.screenshot({ path: `screenshots/${name}.png` });
  expect(await inSafeAreas(page, area), `${name}: in den Rändern`).toEqual([]);
  expect(await smallTargets(page), `${name}: zu kleine Tap-Ziele`).toEqual([]);
}

/**
 * Kontrast der Schrift zu dem, was hinter ihr zu sehen ist (Mittel je Zeile); der schlechteste zählt. Gemessen wird am fertigen
 * Bild mit durchsichtiger Schrift ohne ihren Schatten – der hilft beim Lesen, zählt hier aber nicht mit.
 */
export async function textContrast(page: Page): Promise<number> {
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="film-text"] span')].flatMap((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return [...range.getClientRects()].map(({ x, y, width, height }) => ({ x, y, width, height, color: getComputedStyle(line).color.match(/[\d.]+/g)!.map(Number) }));
    }),
  );
  const hidden = await page.addStyleTag({ content: '[data-testid="film-text"]{color:transparent!important;text-shadow:none!important}' });
  const picture = (await page.screenshot()).toString('base64');
  await hidden.evaluate((element) => (element as unknown as HTMLElement).remove());
  return page.evaluate(
    async ({ picture, lines }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const scale = image.width / innerWidth;
      const linear = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      const light = (r: number, g: number, b: number) => 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
      const ratios = lines.map(({ x, y, width, height, color }) => {
        const { data } = pen.getImageData(x * scale, y * scale, width * scale, height * scale);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += light(data[i]!, data[i + 1]!, data[i + 2]!);
        return (light(color[0]!, color[1]!, color[2]!) + 0.05) / (sum / (data.length / 4) + 0.05);
      });
      return Number(Math.min(...ratios).toFixed(2));
    },
    { picture, lines },
  );
}
