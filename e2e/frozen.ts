// Eingefrorene Bildschirme: So sahen Haus, Campingbus, Reisetagebuch und Geschenke aus Kapitel 1 und 2 am 2026-12-22 aus,
// und so bleiben sie (feste Bedingung des Nutzers). Zwei Vergleiche, beide mit Dateien in e2e/frozen/:
// - `expectSameScreen`: das DOM als lesbarer Text, auf jedem Rechner. Zeichnungen stehen darin nur mit Länge und Prüfsumme
//   (ihre Inhalte bewacht scripts/frozen-content.test.ts), die von Svelte erzeugten Klassennamen gar nicht.
// - `expectSameLook`: ein verkleinertes Bild des ganzen Bildschirms, nur unter Windows (Linux zeichnet Schrift anders). Es fängt,
//   was im DOM nicht steht: geänderte Farben, Abstände, Ebenen.
// Ausgenommen ist die Lage der Ortsschilder auf der Karte (`TripMap`, `.tag`): Die App misst sie aus, und schon die Version vom
// 2026-12-22 kam für Chiang Mai, Hạ Long und Đà Nẵng mal auf die eine, mal auf die andere von zwei guten Lagen. Ihr Text wird
// verglichen; dass kein Schild einen Punkt oder ein anderes verdeckt, prüft e2e/trip.spec.ts.
// Neu schreiben (nur, wenn der Nutzer genau diese Änderung will): `npx playwright test past-chapters --update-snapshots`.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';

/** Das DOM eines Elements als eingerückter Text, ohne alles, was sich ohne sichtbare Folge ändern darf. */
export async function screenText(page: Page, selector: string): Promise<string> {
  await settled(page);
  return page.locator(selector).evaluate((root) => {
    /** FNV-1a: reicht, um eine geänderte Zeichnung zu bemerken. */
    const hash = (text: string) => {
      let h = 0x811c9dc5;
      for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
      return (h >>> 0).toString(16).padStart(8, '0');
    };
    const attributes = (element: Element) =>
      [...element.attributes]
        .filter(({ name }) => !(element.matches('[data-testid="trip-map"] .tag') && (name === 'data-side' || name === 'style')))
        .map(({ name, value }) => {
          if (name === 'class') value = value.split(/\s+/).filter((token) => token && !/^(s|svelte)-[\w-]+$/.test(token)).join(' ');
          if (value.startsWith('blob:')) value = 'blob:';
          return name === 'class' && value === '' ? '' : ` ${name}="${value}"`;
        })
        .sort()
        .join('');
    const flat = (node: Node): string => {
      if (node instanceof Text) return (node.textContent ?? '').replace(/\s+/g, ' ');
      if (!(node instanceof Element)) return '';
      return `<${node.localName}${attributes(node)}>${[...node.childNodes].map(flat).join('')}</${node.localName}>`;
    };
    const lines: string[] = [];
    const write = (node: Node, depth: number): void => {
      const indent = '  '.repeat(depth);
      if (node instanceof Text) {
        const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (text) lines.push(indent + text);
        return;
      }
      if (!(node instanceof Element)) return;
      const inner = [...node.childNodes].map(flat).join('');
      const open = `${indent}<${node.localName}${attributes(node)}>`;
      if (node.localName === 'svg' && inner.length > 600) lines.push(`${open} [Zeichnung: ${inner.length} Zeichen, ${hash(inner)}]`);
      else {
        lines.push(open);
        for (const child of node.childNodes) write(child, depth + 1);
      }
    };
    write(root, 0);
    return `${lines.join('\n')}\n`;
  });
}

/** Schriften geladen, Einblenden vorbei, zwei Bilder gezeichnet. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('main > .screen')].flatMap((screen) => screen.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

/** Der offene Bildschirm ist Zeichen für Zeichen derselbe wie eingefroren. */
export async function expectSameScreen(page: Page, name: string): Promise<void> {
  expect(await screenText(page, 'main > .screen'), `${name}: das DOM hat sich geändert`).toMatchSnapshot(`${name}.txt`);
}

/** Ändert die Größe des Bildschirms und wartet, bis die Seite sie übernommen hat – WebKit tut das nicht sofort. */
async function resize(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.waitForFunction((size) => window.innerWidth === size.width && window.innerHeight === size.height, { width, height });
  await settled(page);
}

/** So weit darf der Mittelwert einer Kachel abweichen (von 255). Darunter liegen Rundung und Kompression, darüber sieht man es. */
const TOLERANCE = 6;
const TILE = 8;

/** Der offene Bildschirm sieht in voller Länge aus wie eingefroren (nur Windows). */
export async function expectSameLook(page: Page, name: string): Promise<void> {
  if (process.platform !== 'win32') return;
  const file = `e2e/frozen/${name}.webp`;
  const before = page.viewportSize()!;
  // Ein so hoher Bildschirm, dass nichts mehr rollt: Dann ist alles auf einem Bild.
  const height = await page.locator('main').evaluate((main) => window.innerHeight - main.clientHeight + main.scrollHeight);
  await resize(page, before.width, height);
  const png = await page.locator('main').screenshot({ scale: 'css', animations: 'disabled', style: '[data-testid="trip-map"] .tag { visibility: hidden !important; }' });
  await resize(page, before.width, before.height);
  const small = sharp(png).removeAlpha().resize({ width: Math.round(before.width / 2) });
  const webp = await small.clone().webp({ quality: 88 }).toBuffer();
  const info = test.info();
  if (info.config.updateSnapshots === 'all' || info.config.updateSnapshots === 'changed') {
    await mkdir('e2e/frozen', { recursive: true });
    await writeFile(file, webp);
    return;
  }
  if (!existsSync(file)) throw new Error(`${file} fehlt – mit --update-snapshots anlegen`);
  const [now, then] = await Promise.all([webp, await readFile(file)].map((image) => sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  const size = ({ width, height }: { width: number; height: number }) => `${width}×${height}`;
  const fail = async (what: string) => {
    await info.attach(`${name}-jetzt`, { body: webp, contentType: 'image/webp' });
    await info.attach(`${name}-eingefroren`, { path: file, contentType: 'image/webp' });
    await writeFile(info.outputPath(`${name}-jetzt.webp`), webp);
    throw new Error(`${name}: ${what} (Vergleich: ${info.outputPath(`${name}-jetzt.webp`)} und ${file})`);
  };
  if (size(now!.info) !== size(then!.info)) return fail(`andere Größe, ${size(now!.info)} statt ${size(then!.info)}`);
  const { width, height: rows, channels } = now!.info;
  const off: string[] = [];
  for (let y = 0; y < rows; y += TILE) {
    for (let x = 0; x < width; x += TILE) {
      for (let c = 0; c < channels; c++) {
        let [sum, count] = [0, 0];
        for (let dy = 0; dy < TILE && y + dy < rows; dy++) for (let dx = 0; dx < TILE && x + dx < width; dx++, count++) sum += now!.data[((y + dy) * width + x + dx) * channels + c]! - then!.data[((y + dy) * width + x + dx) * channels + c]!;
        if (Math.abs(sum / count) > TOLERANCE) {
          off.push(`${x},${y}`);
          break;
        }
      }
    }
  }
  if (off.length > 0) await fail(`${off.length} Stellen sehen anders aus, die erste bei ${off[0]} (halbe Größe)`);
}
