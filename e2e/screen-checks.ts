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
