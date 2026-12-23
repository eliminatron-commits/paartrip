// Die Ente: landet nachts auf der Reling, sieht sich um und fliegt weiter. Einzelteile in cm, Blick nach rechts,
// Ursprung im Hüftgelenk; zusammengesetzt wird sie je Bild aus einer Pose.
import { rng, lerp, paint } from '../kit.js';

const TORSO = 'M8 -12.5C13 -12 17.500 -8 17.500 -1.500C17.500 5 12 9 4 10C-5 11 -13 9 -19 4.500C-23 2 -27 0 -32 -1.500C-33 -2.600 -32.600 -4 -31 -4.400C-25 -6 -21 -8 -15 -10.500C-8 -13 1 -14 8 -12.500Z';
function torso(s) {
  return paint(-38, -20, 22, 14, s, (K) => {
    const R = rng(12);
    K.f(TORSO, K.lg(0, -13, 0, 11, '#c9c2b8', '#dcd7ce', '#b9b0a8', '#7f7679'));
    K.clip(TORSO, () => {
      for (let i = 0; i < 90; i++) { const x = -20 + R() * 28, y = -8 + R() * 16; K.l(`M${x} ${y}q1.500 .8 3 0`, '#8d857f', .350, .45); }
      K.f('M-18 -14H-40V8H-18C-21 2 -21 -6 -18 -14Z', K.lg(-18, 0, -26, 0, '#23242c', '#15161c')); K.f('M-24.500 -9L-36 -7V2L-25.500 1C-27 -2 -26.500 -6 -24.500 -9Z', K.lg(-24, 0, -34, 0, '#cfc7ba', '#f6f1e6')); for (const y of [-5.500, -3.600, -1.800]) K.l(`M-25.500 ${y}L-33 ${y + 1.400}`, '#8d857f', .450, .7);
      K.f('M5 -16C1 -8 3 3 9 13H24V-16Z', K.lg(4, 0, 17, 0, '#6d3823', '#8c4a2c', '#5a2c1d')); for (let i = 0; i < 26; i++) K.l(`M${5 + R() * 11} ${-9 + R() * 16}q1.200 1.200 2.400 0`, '#b8744c', .450, .6);
      K.softL('M4 -12.500C-6 -13 -14 -10 -20 -8', 'rgba(255,250,236,.7)', 1.600, 3); K.softL('M14 7C4 11 -10 11 -20 4', 'rgba(40,24,40,.8)', 4, 5);
    });
    K.f('M-17 -9C-21 -9.500 -25 -9.600 -25.600 -12C-25.800 -13.600 -23.600 -13.800 -23.400 -12.400C-22 -12.600 -19 -11.500 -17 -9Z', '#15161c');
  });
}
/** angelegter Flügel mit blauem Spiegel */
function folded(s) {
  return paint(-34, -18, 14, 10, s, (K) => {
    const d = 'M9.500 -6C6 -12.500 -4 -13.500 -14 -10.500C-20 -9 -26 -7.500 -30.500 -6.500C-26 -3.500 -20 -1 -14 2C-6 5.500 6 4 9.500 -6Z';
    K.soft(d, 'rgba(30,16,30,.55)', 3, 0, 1.500); K.f(d, K.lg(0, -13, 0, 5, '#b3a698', '#93877b', '#776b63'));
    K.clip(d, () => {
      for (const [a, b, c] of [[-9.500, -26, -7.500], [-6.500, -24, -4.500], [-3.500, -20, -1.500]]) K.softL(`M7 ${a + 1}C-4 ${a} -14 ${a + 1} ${b} ${c}`, 'rgba(60,46,48,.7)', .8, 1.200);
      K.f('M-31 -9L-17 -8.500L-19 1L-31 -3Z', K.lg(-17, 0, -30, 0, 'rgba(66,56,54,0)', '#4a4040')); K.softL('M8 -7C2 -12 -8 -12 -20 -8.500', 'rgba(255,246,230,.75)', 1.300, 2);
      K.f('M-4 .3L-14.500 -1.800L-16 3L-3.500 5.200Z', '#f6f1e6').f('M-4.600 1.200L-14.300 -.8L-15.300 2L-4.300 4Z', K.lg(-15, 0, -4, 0, '#2b46b0', '#4a7be0', '#2c4fb8'));
    });
  });
}
/** ausgebreiteter Flügel, zeigt nach oben; under: helle Unterseite, sonst Oberseite mit Spiegel */
function wing(s, under) {
  return paint(-26, -48, 14, 6, s, (K) => {
    const c = under ? ['#f4efe4', '#d9d1c6', '#a79c98'] : ['#a99c8e', '#8c8075', '#5b5150'];
    for (let i = 0; i < 9; i++) { const a = lerp(-.10, .86, i / 8), l = lerp(29, 20, i / 8), x = lerp(1, -7.500, i / 8), y = lerp(-19, -13, i / 8); K.at(x, y, 1, -a, () => K.f(`M-2.300 3C-3 ${-l * .6} -1.600 ${-l} 0 ${-l}C1.800 ${-l} 2.800 ${-l * .6} 2.300 3Z`, K.lg(0, 0, 0, -l, c[1], c[2])).l(`M0 2V${-l + 1.500}`, under ? '#8d8285' : '#40383a', .400, .55)); }
    const arm = 'M7 2C9.500 -8 8 -18 3 -25C-2 -24 -9 -19 -14 -10C-16 -6 -15.500 -1 -13 2Z'; K.f(arm, K.lg(8, 0, -14, 0, c[0], c[1], c[1]));
    K.clip(arm, () => { if (!under) { K.f('M-18 -9L-8 -20L-5 -17.500L-12 2H-17Z', '#f6f1e6').f('M-17 -8L-8.500 -18L-6.300 -16.200L-13 1.500H-16.500Z', K.lg(-15, 0, -6, -12, '#2b46b0', '#4a7be0')); } for (const k of [.3, .6]) K.softL(`M${lerp(6, -12, k)} 2C${lerp(8, -9, k)} -8 ${lerp(7, -6, k)} -16 ${lerp(3, -3, k)} -24`, 'rgba(70,54,60,.5)', .9, 1.600); });
    K.l('M7.200 1C9.500 -8 8 -18 3 -25', under ? '#fffaf0' : '#d9cbb9', 1.200, .8);
  });
}
const GREEN = (K) => K.lg(-2, -24, 12, -8, '#3fae7c', '#1c7351', '#0f4a3c', '#0a2f2e');
const NECK = 'M-6.500 4C-6 -4 -2.500 -8 -1 -12.500C-1.500 -19 2.500 -23.800 7.400 -23.800C12.200 -23.800 14.800 -20.400 14.200 -16.600C13.700 -13 10.200 -11.600 9 -8.500C8 -5 8.600 -1 8.500 3.500C4 7 -3 7.500 -6.500 4Z';
const chestnut = (K) => K.lg(-6, 0, 8, 0, '#7d4129', '#8c4a2c', '#5a2c1d');
/** Hals und Kopf im Profil */
function headSide(s) {
  return paint(-10, -28, 28, 9, s, (K) => {
    K.f('M13 -19.600C16 -19 19 -17.600 23 -16.800C24.600 -16.300 24.600 -14.600 23 -14.200C19 -13.700 16 -13.700 12.500 -14.600Z', K.lg(0, -20, 0, -14, '#ffd766', '#e5a92f', '#a8701c')); K.l('M13.500 -15.900C17 -15 20 -15.200 23.400 -15.500', '#8a5a18', .500, .9).e(16.500, -17.600, .8, .4, '#7a4c14', .9, .3).e(23.200, -15.900, .9, .9, '#6b4616');
    K.f(NECK, GREEN(K)); K.clip(NECK, () => { K.f('M-10 -2.500C-3 .8 4 .6 12 -3.500V10H-10Z', chestnut(K)); K.l('M-8 -3.800C-2 -.6 5 -.8 11 -4.800', '#fbf7ec', 2.100); K.softL('M1 -21C3 -24 9 -24.500 12 -22', 'rgba(170,255,214,.9)', 1.500, 2.500); K.softL('M8.500 -9C7 -6 8 -2 8 3', 'rgba(4,20,24,.75)', 2.500, 3); K.softL('M-3 -8C-1.500 -11 -1 -14 0 -18', 'rgba(150,240,210,.5)', 1.400, 2.500); });
    K.e(9.600, -19, 1.500, 1.500, '#08090e').e(10.100, -19.600, .55, .55, '#fffdf2');
  });
}
/** Kopf zu uns gedreht */
function headFront(s) {
  return paint(-12, -28, 18, 9, s, (K) => {
    const d = 'M-6.500 4C-6 -3 -3.500 -7 -3 -11C-4.800 -14 -4.600 -18.500 -2.400 -21C.5 -24.400 6 -24.400 8.900 -21C11 -18.500 11.200 -14 9.500 -11C9.300 -6 8.600 -1 8.500 3.500C4 7 -3 7.500 -6.500 4Z'; K.f(d, GREEN(K)); K.clip(d, () => { K.f('M-10 -2.500C-3 .8 4 .6 12 -3.500V10H-10Z', chestnut(K)); K.l('M-8 -3.800C-2 -.6 5 -.8 11 -4.800', '#fbf7ec', 2.100); K.softL('M-2 -21C1 -24.500 6 -24.500 9 -20.500', 'rgba(170,255,214,.9)', 1.400, 2.500); });
    K.f('M.2 -17.500C2 -18.600 4.600 -18.600 6.300 -17.500C7 -14.500 7.600 -12 7.200 -10.600C5.500 -9 1 -9 -.7 -10.600C-1.100 -12 -.5 -14.500 .2 -17.500Z', K.lg(0, -18, 0, -9, '#ffd766', '#e5a92f', '#a8701c')); K.l('M-.6 -11C1.500 -9.900 5 -9.900 7.100 -11', '#8a5a18', .500, .8).e(2, -14.600, .4, .7, '#7a4c14').e(4.600, -14.600, .4, .7, '#7a4c14');
    for (const x of [-2.500, 9]) K.e(x, -17.800, 1.150, 1.500, '#08090e').e(x + .3, -18.400, .45, .45, '#fffdf2');
  });
}
/** Hals im Flug weit nach vorn gestreckt */
function headFly(s) {
  return paint(-9, -18, 40, 11, s, (K) => {
    K.f('M26.500 -10C30 -9.300 33.500 -8.200 37 -7.400C38.400 -6.900 38.200 -5.200 36.800 -5C33 -4.600 29 -4.800 25.500 -5.500Z', K.lg(0, -10, 0, -5, '#ffd766', '#e5a92f', '#a8701c'));
    const d = 'M-4 -5C4 -8 10 -9.500 15.500 -11.500C19 -14 25 -13.500 27.300 -10.500C28.600 -8 27.500 -5 24.500 -4C20 -2.800 16 -2.500 11.500 -.5C7 2 3 6 -2 8C-7 6 -8 -3 -4 -5Z'; K.f(d, K.lg(0, -13, 0, 0, '#3fae7c', '#1c7351', '#0c3b33')); K.clip(d, () => { K.f('M-12 -14H4C6.500 -8 7.500 -2 8.500 6L-12 14Z', K.lg(0, -8, 0, 8, '#8c4a2c', '#5a2c1d')); K.l('M4.800 -11C7 -6 8 -2 9 4', '#fbf7ec', 2.100); K.softL('M14 -11C19 -14 25 -13.500 27 -10.500', 'rgba(170,255,214,.85)', 1.200, 2); });
    K.e(23.500, -9, 1.300, 1.300, '#08090e').e(23.900, -9.500, .5, .5, '#fffdf2');
  });
}
const LEG = ['#f0933a', '#c4611f'];
const legs = (s) => paint(-10, -2, 14, 22, s, (K) => { for (const [x, c, l] of [[3.500, LEG[1], 14.600], [-1.500, LEG[0], 16]]) K.l(`M${x} 4L${x - .5} ${l - 1.500}`, c, 1.900).f(`M${x - 2.200} ${l + .4}L${x} ${l - 2.400}C${x + 3} ${l - 1.800} ${x + 6} ${l - 1} ${x + 8.500} ${l + .4}Z`, c).l(`M${x} ${l - 2}L${x + 7} ${l}`, '#8a3f12', .400, .6); });
/** Füße nach vorn gestreckt: Bremsen vor der Landung */
const legsOut = (s) => paint(-4, -4, 24, 20, s, (K) => { for (const [y, c] of [[2, LEG[1]], [5, LEG[0]]]) K.l(`M0 ${y}L10 ${y + 5}`, c, 1.900).f(`M9 ${y + 6.500}L10.500 ${y + 3}L18.500 ${y - 2}C19 ${y + 2} 17 ${y + 6} 14 ${y + 9}Z`, c); });
const fan = (s) => paint(-24, -14, 4, 14, s, (K) => { for (let i = 0; i < 7; i++) K.at(0, 0, 1, lerp(-.62, .62, i / 6), () => K.f('M0 -1.500C-8 -3 -16 -2.800 -20 0C-16 2.800 -8 3 0 1.500Z', K.lg(0, 0, -20, 0, '#6d6462', '#f6f1e6')).l('M-3 0H-18', '#8d857f', .400, .6)); });

export const parts = (tex) => ({ torso: tex(torso(5)), fold: tex(folded(5)), under: tex(wing(4, true)), upper: tex(wing(4, false)), side: tex(headSide(5)), front: tex(headFront(5)), fly: tex(headFly(5)), legs: tex(legs(5)), out: tex(legsOut(5)), fan: tex(fan(4)) });

/** p: x, y (Hüfte), z, th Neigung, k Größe, wing Flügelhöhe −1…1, open 0…1, fly 0…1 Hals gestreckt, look −1/0/1, nod, stand/reach 0…1, a Deckkraft; o Licht */
export function draw(G, T, p, o) {
  const c = Math.cos(p.th), s = Math.sin(p.th), k = p.k, m = k * .01, q = (x, y) => [p.x + (x * c + y * s) * m, p.y + (x * s - y * c) * m];
  const put = (t, x, y, z, e = {}) => { const [X, Y] = q(x, y); G.sprite(t, X, Y, p.z - z, { ...o, rot: p.th + (e.rot ?? 0), sx: k * (e.sx ?? 1), sy: k * (e.sy ?? 1), skew: e.skew ?? 0, a: p.a * (e.a ?? 1), amb: e.dim ? o.amb.map((v) => v * e.dim) : o.amb }); };
  const flap = (x, y, z, dim, rot) => { if (p.open <= .02) return; const up = p.wing > 0, h = Math.max(.15, Math.abs(p.wing)); put(up === (dim === undefined) ? T.under : T.upper, x, y, z, { sx: lerp(.45, 1, p.open), sy: (up ? 1 : -.86) * h * lerp(.35, 1, p.open), skew: .16 * (1 - h), rot, a: Math.min(1, p.open * 2.5), dim }); };
  flap(7, -9, 0, .72, -.10);
  if (p.reach > .01) put(T.fan, -21, -4, .001, { a: p.reach });
  if (p.stand > .01) { const [X, Y] = [p.x, p.foot + 16 * m]; G.sprite(T.legs, X, Y, p.z - .002, { ...o, rot: 0, sx: k, sy: k, a: p.a * p.stand }); }
  if (p.reach > .01) put(T.out, 1, 6, .002, { a: p.reach, rot: -.25 });
  put(T.torso, 0, 0, .003, { rot: p.wag ?? 0 });
  if (p.open < .98) put(T.fold, 0, 0, .004, { a: 1 - p.open, rot: p.wag ?? 0 });
  const near = () => flap(5, -8, .006, undefined, .06);
  // Der Hals schwenkt; in der Mitte wechselt die Zeichnung, beide Köpfe liegen dort fast übereinander
  if (p.fly >= .5) put(T.fly, 11, -5, .005, { rot: -.55 * p.th + .7 * (1 - p.fly) });
  else { const t = Math.abs(p.look) < .5 ? T.front : T.side; put(t, 10.5, -7 + p.nod, .005, { rot: -p.th * .85 + (p.tip ?? 0) - .7 * p.fly, sx: Math.abs(p.look) < .5 ? 1 : p.look }); }
  near();
}
