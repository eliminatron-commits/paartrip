// Prüfungen für Home einer Reise, gemeinsam für den Bus (trip.spec.ts) und das Boot (voyage.spec.ts): Schilder und Tippflächen
// der Karte, kein seitliches Rollen der Seite, keine doppelte id, das Querformat.
import { expect, type Page } from '@playwright/test';
import { SAFE_AREA_LANDSCAPE } from './phones.ts';

const map = (page: Page) => page.getByTestId('trip-map');

/** Das Querformat eines großen iPhones samt Rändern an den Seiten. */
export async function landscape(page: Page): Promise<void> {
  await page.setViewportSize({ width: 956, height: 440 });
  await page.evaluate((area) => {
    const style = document.createElement('style');
    style.textContent = `:root{--safe-top:${area.top}px !important;--safe-right:${area.right}px !important;--safe-bottom:${area.bottom}px !important;--safe-left:${area.left}px !important}`;
    document.documentElement.append(style);
  }, SAFE_AREA_LANDSCAPE);
}

/** Kein waagerechtes Rollen, weder auf der Seite noch im Inhaltsbereich. */
export async function expectNoSideScroll(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), where).toBeLessThanOrEqual(0);
  expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth), `${where} im Inhaltsbereich`).toBeLessThanOrEqual(0);
}

/**
 * Jedes Namensschild der Karte liegt ganz auf ihr, ist mindestens 15 px groß – ohne Zoomen lesbar – und verdeckt
 * weder ein anderes Schild noch einen Punkt – auch nicht den eigenen (am Rand eingerückt könnte es unter ihn rutschen).
 */
export async function expectTagsReadable(page: Page, where: string): Promise<void> {
  // Die Schilder ordnen sich nach einer Änderung der Breite erst im nächsten Bild neu: abwarten, bis es steht.
  const measure = () => map(page).evaluate((chart) => {
    const box = chart.getBoundingClientRect();
    const hits = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const tags = [...chart.querySelectorAll<HTMLElement>('.tag')];
    return tags.flatMap((tag, i) => {
      const rect = tag.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(tag).fontSize);
      const found: string[] = [];
      if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5) found.push(`${tag.textContent} ragt seitlich hinaus`);
      if (size < 15) found.push(`${tag.textContent} ist nur ${size}px groß`);
      for (const other of tags.slice(i + 1)) if (hits(rect, other.getBoundingClientRect())) found.push(`${tag.textContent} überdeckt ${other.textContent}`);
      const mine = tag.closest('[data-testid="stop"]');
      // Das Schild steht bei seinem Punkt: höchstens 18 px neben dessen Mitte (es beginnt 15–17 px daneben).
      const own = mine?.querySelector('.dot')?.getBoundingClientRect();
      if (own) {
        const [x, y] = [own.left + own.width / 2, own.top + own.height / 2];
        if (x < rect.left - 18 || x > rect.right + 18 || y < rect.top - 18 || y > rect.bottom + 18) found.push(`${tag.textContent} steht nicht bei seinem Punkt`);
      }
      for (const stop of chart.querySelectorAll<HTMLElement>('[data-testid="stop"]')) {
        const dot = stop.querySelector('.dot');
        if (!dot || !hits(rect, dot.getBoundingClientRect())) continue;
        found.push(stop === mine ? `${tag.textContent} verdeckt den eigenen Punkt` : `${tag.textContent} verdeckt den Punkt von ${stop.dataset.stop}`);
      }
      return found;
    });
  });
  await expect.poll(measure, { message: `${where}: Namen auf der Karte` }).toEqual([]);
}

/**
 * Die Tippflächen erreichter Halte sind Kreise von 44 px, die sich nicht überdecken, und ein Tippen darauf trifft den
 * Halt selbst – nicht den Platzhalter eines Nachbarn, der noch nicht erreicht ist. Abgetastet wird, was an Punkten
 * auf einem Ring knapp innerhalb der Tippfläche tatsächlich oben liegt.
 */
export async function expectStopsTappable(page: Page, where: string): Promise<void> {
  const problems = await map(page).evaluate((chart) => {
    const found: string[] = [];
    const main = document.querySelector('main')!;
    const buttons = [...chart.querySelectorAll<HTMLElement>('[data-testid="stop"] button.hit')];
    const idOf = (element: Element) => (element.closest('[data-testid="stop"]') as HTMLElement | null)?.dataset.stop ?? '?';
    const centers = buttons.map((button) => {
      const r = button.getBoundingClientRect();
      return { id: idOf(button), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    for (const [i, one] of centers.entries()) {
      for (const two of centers.slice(i + 1)) {
        const gap = Math.hypot(one.x - two.x, one.y - two.y);
        if (gap < 44 - 0.5) found.push(`${one.id} und ${two.id} liegen nur ${gap.toFixed(1)} px auseinander`);
      }
    }
    for (const button of buttons) {
      // Den Halt in die Mitte des Inhaltsbereichs rollen (nur den Inhaltsbereich: Die Karte selbst rollt nicht).
      const before = button.getBoundingClientRect();
      const frame = main.getBoundingClientRect();
      main.scrollTop += before.top + before.height / 2 - (frame.top + frame.height / 2);
      const r = button.getBoundingClientRect();
      const [cx, cy, radius] = [r.left + r.width / 2, r.top + r.height / 2, r.width / 2 - 1.5];
      const points = [[cx, cy], ...Array.from({ length: 16 }, (_, k) => [cx + radius * Math.cos((k * Math.PI) / 8), cy + radius * Math.sin((k * Math.PI) / 8)])];
      for (const [x, y] of points) {
        const top = document.elementFromPoint(x!, y!);
        if (top?.closest('button') === button) continue;
        found.push(`${idOf(button)}: bei (${Math.round(x! - cx)}, ${Math.round(y! - cy)}) liegt <${top?.tagName.toLowerCase()} class="${top?.getAttribute('class') ?? ''}"> von ${top ? idOf(top) : '-'}`);
      }
    }
    return found;
  });
  expect(problems, `${where}: Tippflächen der Halte`).toEqual([]);
}

/** Eine doppelte id im DOM würde Zeichnungen ineinander greifen lassen. */
export async function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
}
