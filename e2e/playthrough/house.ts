// Das Haus im Durchlauf: Bauzüge (einer wählt, der andere setzt), Meilenstein-Szenen mit ihren Geschenken, Dekostücke,
// geheime und feste Gutscheine samt Einlösen. Alles über die Oberfläche; welche Stücke und Plätze drankommen, wechselt.
import { expect, type Page } from '@playwright/test';
import { LIMITS } from '../../shared/limits.ts';
import type { Slot } from '../../shared/model.ts';
import { partingLine } from '../../src/lib/trip.ts';
import { moveCard, openTab, pieceInHouse, wrapGift } from '../phones.ts';
import { checkScreen } from '../screen-checks.ts';
import { couponAt, decoAt, every, kindOfSpot, legOf, trip } from './content.ts';
import { pad } from './pick.ts';
import { NAMES } from './questions.ts';
import { bus, catchUp, OTHER, phoneOf, type Run, scene, SLOTS, standingPieces } from './run.ts';
import { sampleText } from './texts.ts';

// ---------------------------------------------------------------- Plätze setzen

/** Tippt auf einen leuchtenden Platz (der `pick`-te, reihum) und prüft, dass das Stück dort steht und zu dem Platz passt. */
async function placeOnGlowingSpot(run: Run, page: Page, pieceId: string, pick: number): Promise<void> {
  const targets = bus(page).locator('button.target');
  await expect(targets.first()).toBeVisible();
  const spots = await targets.evaluateAll((list) => list.map((element) => element.getAttribute('data-spot') ?? ''));
  const spot = spots[pick % spots.length]!;
  const piece = trip.pieces.find((p) => p.id === pieceId)!;
  // Jeder leuchtende Platz ist von der Art, auf die das Stück passt.
  for (const glowing of spots) expect(piece.fits, `${glowing} leuchtet für ${pieceId}`).toContain(kindOfSpot(glowing));
  await bus(page).locator(`button.target[data-spot="${spot}"]`).click();
  await expect(pieceInHouse(page, pieceId)).toHaveAttribute('data-spot', spot);
  run.placed.set(pieceId, spot);
  run.standing += 1;
  await expect(standingPieces(page)).toHaveCount(run.standing);
  await expect(page.getByTestId('placing-bar')).toHaveCount(0);
}

// ---------------------------------------------------------------- Bauzug

/** Wer im `k`-ten Bauzug wählt: Der erste wählt, was die Inhalte sagen, dann wechselt es. */
const chooserOf = (k: number): Slot => (k % 2 === 1 ? trip.build.firstChooser : OTHER[trip.build.firstChooser]);

/** Der `k`-te Bauzug: Der eine wählt ein Stück aus dem Angebot, der andere setzt es auf einen leuchtenden Platz. */
export async function playTurn(run: Run, k: number): Promise<void> {
  const chooser = chooserOf(k);
  const placer = OTHER[chooser];
  const [c, p] = [phoneOf(run, chooser).page, phoneOf(run, placer).page];
  await openTab(c, 'Home');
  await openTab(p, 'Home');
  await catchUp(c, () => expect(moveCard(c)).toHaveAttribute('data-kind', 'choose', { timeout: 1500 }));
  await catchUp(p, () => expect(moveCard(p)).toHaveAttribute('data-kind', 'wait-choose', { timeout: 1500 }));
  await expect(moveCard(c)).toContainText('Choose a piece for the bus.');

  // Wechselnd das erste, zweite, dritte Stück des Angebots.
  const options = c.getByRole('radio');
  const count = await options.count();
  expect(count, 'das Angebot').toBeGreaterThan(0);
  expect(count, 'das Angebot').toBeLessThanOrEqual(trip.build.offerSize);
  const option = options.nth((k * 2 + 1) % count);
  const pieceId = (await option.getAttribute('data-piece')) ?? '';
  const name = (await option.locator('.name').innerText()).toLowerCase();
  await option.click();
  await c.getByRole('button', { name: `Choose the ${name}` }).click();
  await expect(moveCard(c)).toHaveAttribute('data-kind', 'wait-place');

  await catchUp(p, () => expect(moveCard(p)).toHaveAttribute('data-kind', 'place', { timeout: 1500 }));
  await p.getByRole('button', { name: 'Find a spot' }).click();
  await expect(p.getByTestId('placing-bar')).toContainText(`Tap a glowing spot for the ${name}.`);
  await placeOnGlowingSpot(run, p, pieceId, k * 3 + 1);

  // Der Server hat es bestätigt: Das andere Gerät sieht das Stück am selben Platz, und nichts wartet mehr.
  await catchUp(c, async () => {
    await expect(pieceInHouse(c, pieceId)).toHaveAttribute('data-spot', run.placed.get(pieceId)!, { timeout: 1500 });
  });
  await expect(standingPieces(c)).toHaveCount(run.standing);
  await expect(moveCard(c)).toHaveCount(0);
  await expect(moveCard(p)).toHaveCount(0);
}

/** Kommt nach der `n`-ten Aufgabe ein Bauzug? Wenn ja, der wievielte. */
export const turnAfter = (n: number): number | null => (n % every === 0 ? n / every : null);

// ---------------------------------------------------------------- Meilenstein und Geschenk

interface GiftCoupon {
  from: Slot;
  to: Slot;
  text: string;
}

/** Was in diesem Meilenstein-Geschenk liegt: die Gutscheine dort – feste und hinterlegte –, sonst das Dekostück. */
function giftAt(run: Run, milestone: number): { coupons: GiftCoupon[]; deco: ReturnType<typeof decoAt> } {
  const fixed = couponAt(milestone);
  const secrets = run.deposits.filter((d) => d.milestone === milestone);
  const coupons: GiftCoupon[] = [...(fixed ? [{ from: fixed.from, to: fixed.to, text: fixed.text }] : []), ...secrets.map((d) => ({ from: d.from, to: d.to, text: d.text }))];
  return { coupons, deco: coupons.length === 0 ? decoAt(milestone) : undefined };
}

/** Diese festen Gutscheine löst das Paar ein (die ersten beiden der Reise); wer sie bekommt, geht dafür zu Gifts. */
const redeemed = new Set(trip.coupons.slice(0, 2).map((c) => c.text));

/** Wer das Dekostück eines Meilensteins aufstellt: wechselnd. */
const placerOf = (milestone: number): Slot => (trip.milestones.indexOf(milestone) % 2 === 0 ? 'a' : 'b');

/**
 * Die Meilenstein-Szene auf einem Gerät, falls sie über der App liegt: Abschied, Geschichte, Geschenk öffnen, dann je nach
 * Geschenk weiter. Jedes Gerät geht für sich vor; erst danach prüft `checkGifts` das Zusammenspiel. Liefert, ob eine Szene da war.
 */
export async function handleScene(run: Run, slot: Slot): Promise<boolean> {
  const page = phoneOf(run, slot).page;
  const overlay = scene(page);
  if (!(await overlay.isVisible())) return false;
  const milestone = run.n;
  const leg = legOf(milestone);
  const story = trip.story.find((s) => s.milestone === milestone);
  const gift = giftAt(run, milestone);
  const prefix = `play-stop${pad(leg.index + 1)}`;

  await expect(overlay.locator('.eyebrow').first()).toHaveText(partingLine(trip, leg));
  if (story) {
    await expect(overlay.getByRole('heading', { level: 2 })).toHaveText(story.title);
    await expect(overlay).toContainText(story.text);
  }
  await checkScreen(page, `${prefix}-scene-${slot}`);

  await overlay.getByRole('button', { name: 'Open the gift' }).click();
  const inside = overlay.getByTestId('gift-inside');
  await expect(inside).toBeVisible();
  for (const coupon of gift.coupons) {
    await expect(inside).toContainText(coupon.to === slot ? `From ${NAMES[coupon.from]}, for you` : `Your gift for ${NAMES[coupon.to]} is unwrapped`);
    await expect(inside).toContainText(coupon.text);
  }
  if (gift.deco) {
    await expect(inside).toContainText('A special piece for your bus');
    await expect(inside).toContainText(gift.deco.name);
  } else {
    await expect(inside).not.toContainText('A special piece');
  }
  if (gift.coupons.length === 0 && !gift.deco) await expect(inside).toContainText('The bus feels a little more like home.');
  await checkScreen(page, `${prefix}-gift-${slot}`);

  const mine = gift.coupons.filter((c) => c.to === slot);
  if (mine.length > 0) {
    // Die Beschenkte schaut gleich bei den Gutscheinen vorbei – bei den einzulösenden immer, sonst wechselnd.
    const toGifts = mine.some((c) => redeemed.has(c.text)) || legOf(milestone).index % 2 === 0;
    await overlay.getByRole('button', { name: toGifts ? 'See your gifts' : 'Later' }).click();
  } else if (gift.deco && slot === placerOf(milestone)) {
    await overlay.getByRole('button', { name: 'Find a spot for it' }).click();
    await expect(page.getByTestId('placing-bar')).toContainText(`Tap a glowing spot for the ${gift.deco.name.toLowerCase()}.`);
    await placeOnGlowingSpot(run, page, gift.deco.id, legOf(milestone).index * 2 + 1);
  } else {
    // Wer das Dekostück nicht aufstellt: "Later", solange es wartet, danach "Continue".
    await overlay.getByRole('button', { name: /^(Later|Continue)$/ }).click();
  }
  await expect(overlay).toBeHidden();
  return true;
}

/** Nach den Szenen auf beiden Geräten: das Dekostück steht auf beiden am selben Platz; Gutscheine liegen unter Gifts, zwei werden eingelöst. */
export async function checkGifts(run: Run): Promise<void> {
  const milestone = run.n;
  const gift = giftAt(run, milestone);

  if (gift.deco) {
    const spot = run.placed.get(gift.deco.id)!;
    for (const slot of SLOTS) {
      const page = phoneOf(run, slot).page;
      await openTab(page, 'Home');
      await catchUp(page, () => expect(pieceInHouse(page, gift.deco!.id)).toHaveAttribute('data-spot', spot, { timeout: 1500 }));
      await expect(standingPieces(page)).toHaveCount(run.standing);
      // Das Dekostück wartet nicht mehr (ein Bauzug, der zugleich dran ist, steht dort zu Recht).
      await expect(page.locator('[data-testid="move"][data-kind="deco"]')).toHaveCount(0);
    }
  }

  for (const coupon of gift.coupons) {
    const [giver, receiver] = [phoneOf(run, coupon.from).page, phoneOf(run, coupon.to).page];
    const card = (page: Page) => page.locator('[data-testid="gift"]', { hasText: coupon.text });
    // Freigeschaltet und lesbar – bei der Beschenkten und bei der Schenkenden.
    for (const page of [receiver, giver]) {
      await openTab(page, 'Gifts');
      await catchUp(page, () => expect(card(page)).toHaveAttribute('data-state', 'unlocked', { timeout: 1500 }));
      await expect(card(page)).toContainText('Unwrapped');
    }
    await expect(card(giver)).toContainText(`${NAMES[coupon.to]} can redeem it any time.`);

    if (!redeemed.has(coupon.text)) continue;
    // Einlösen: Die Beschenkte fragt an, der Schenkende bestätigt.
    await card(receiver).getByRole('button', { name: 'Redeem' }).click();
    await expect(card(receiver)).toContainText(`You asked to redeem it. Now ${NAMES[coupon.from]} says when it's done.`);
    await expect(card(receiver).getByRole('button')).toHaveCount(0);
    await catchUp(giver, async () => {
      await expect(giver.getByTestId('waiting-gifts')).toBeVisible({ timeout: 1500 });
      await expect(card(giver)).toContainText(`${NAMES[coupon.to]} would like to redeem this.`, { timeout: 1500 });
    });
    await card(giver).getByRole('button', { name: 'Done – mark as redeemed' }).click();
    await expect(card(giver)).toHaveAttribute('data-state', 'redeemed');
    await expect(giver.getByTestId('waiting-gifts')).toHaveCount(0);
    await catchUp(receiver, () => expect(card(receiver)).toHaveAttribute('data-state', 'redeemed', { timeout: 1500 }));
    await expect(card(receiver)).toContainText('Redeemed');
    await expect(card(receiver).getByRole('button')).toHaveCount(0);
  }
}

// ---------------------------------------------------------------- Geheime Gutscheine

/** `from` hinterlegt einen geheimen Gutschein. Die App sagt, an welchem Meilenstein er sich öffnet; der andere sieht ihn nur verhüllt. */
export async function depositSecret(run: Run, from: Slot, seed: number): Promise<void> {
  const to = OTHER[from];
  const text = sampleText(seed, LIMITS.couponTextLength, { full: seed % 2 === 0 });
  const [giver, receiver] = [phoneOf(run, from).page, phoneOf(run, to).page];
  await wrapGift(giver, text);
  const mine = giver.locator('[data-testid="gift"][data-kind="secret"][data-from="me"]', { hasText: text });
  await expect(mine).toHaveAttribute('data-state', 'veiled');
  const opens = /Opens after (\d+) tasks/.exec(await mine.innerText());
  expect(opens, 'die Karte nennt den Meilenstein').not.toBeNull();
  const milestone = Number(opens![1]);

  // Der nächste Meilenstein, der noch aussteht und an dem noch kein Gutschein liegt.
  expect(trip.milestones).toContain(milestone);
  expect(milestone, 'der Meilenstein liegt noch vor uns').toBeGreaterThan(run.n - 1);
  expect(couponAt(milestone), 'an diesem Meilenstein liegt noch kein fester Gutschein').toBeUndefined();
  expect(run.deposits.map((d) => d.milestone), 'und noch kein hinterlegter').not.toContain(milestone);
  run.deposits.push({ from, to, text, milestone });

  // Der andere sieht nur, dass etwas wartet – nie den Text.
  await openTab(receiver, 'Gifts');
  await catchUp(receiver, async () => {
    const theirs = receiver.locator('[data-testid="gift"][data-kind="secret"][data-from="partner"]').last();
    await expect(theirs).toContainText(`A wrapped gift from ${NAMES[from]}`, { timeout: 1500 });
    await expect(theirs).toContainText(`Opens after ${milestone} tasks`);
    await expect(theirs).toHaveAttribute('data-state', 'veiled');
  });
  await expect(receiver.locator('main')).not.toContainText(text);
}

/** Am Morgen eines Meilensteins liegt der feste Gutschein bei der Beschenkten noch verhüllt unter Gifts – ohne seinen Text. */
export async function checkVeiled(run: Run): Promise<void> {
  const coupon = couponAt(run.n);
  if (!coupon) return;
  const page = phoneOf(run, coupon.to).page;
  await openTab(page, 'Gifts');
  const card = page.locator('[data-testid="gift"][data-kind="fixed"][data-state="veiled"]', { hasText: `Opens after ${run.n} tasks` });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(`A wrapped gift from ${NAMES[coupon.from]}`);
  await expect(page.locator('main')).not.toContainText(coupon.text);
}

/**
 * Texte, die auf diesem Gerät noch nirgends stehen dürfen: feste Gutscheine für diesen Spieler und geheime vom anderen, bis
 * ihr Meilenstein erreicht ist. Am Tag des Meilensteins gilt das bis zum letzten Schritt der Aufgabe (`run.closing`).
 */
export function hiddenFor(run: Run, slot: Slot): string[] {
  const waits = (milestone: number) => milestone > run.n || (milestone === run.n && !run.closing);
  return [
    ...trip.coupons.filter((c) => c.to === slot && c.from !== slot && waits(c.milestone)).map((c) => c.text),
    ...run.deposits.filter((d) => d.to === slot && waits(d.milestone)).map((d) => d.text),
  ];
}
