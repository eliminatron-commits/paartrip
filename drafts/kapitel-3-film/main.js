// Probefilm „The Long Way Home“: gemalte Ebenen in echter Perspektive, Wasser und Licht im Shader. Das Bild hängt nur von t ab.
import { makeGL, noiseTex } from './gl.js';
import { rng, clamp, lerp, smooth, track, sample } from './kit.js';
import * as H from './harbour.js';
import * as B from './boat.js';
import * as D from './duck.js';

const RENDER_SCALE = 1.5, HOLD = 4.4, NIGHT = 7.4, LATE = HOLD + NIGHT, DURATION = 53 + LATE;
const shots = [{ id: 'harbour', start: 0, end: 11 }, { id: 'boat', start: 11, end: 20 }, { id: 'sail', start: 20, end: 30.4 + HOLD }, { id: 'duck', start: 30.4 + HOLD, end: 40.6 + HOLD }, { id: 'skies', start: 40.6 + HOLD, end: 43 + LATE }, { id: 'map', start: 43 + LATE, end: DURATION }];
const STILLS = [[0, 5.2], [7.3, 9.6], [11.7, 14.2], [16, 16.5], [20.5, 25.7], [30.2 + HOLD, 38.0], [40.4 + HOLD, 38.5 + NIGHT], [44 + LATE, 53 + NIGHT]]; // ruhige Fassung: [ab Sekunde, gezeigtes Bild]
const capture = new URLSearchParams(location.search).has('capture'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('c'), G = makeGL(canvas, capture), gl = G.gl, { PI, sin, cos, min, max, exp, abs } = Math;

/* ---------- Texte ---------- */
const TEXT = [
  ['say', 'The bus goes home by freighter.', 3.1, 6.7], ['say', 'It has the window seat.', 7.7, 10.6],
  ['say', '<span>The boat is small, second-hand</span><br>and completely empty.', 12.7, 15.9], ['say', 'Almost.', 16.6, 18.7],
  ['say', '<span>Two holes, two patches.</span><br>She’ll do.', 22.3, 25.4], ['say', '<span>The woman calls something.</span><br>The wind takes the first half.', 25.9, 29.7], ['say', '‘… all the way out!’', 30.1, 32.7], ['say', 'You take it as sailing advice.', 34.9, 37.9], ['say', 'Just passing through.', 36.9 + HOLD, 39.7 + HOLD], ['say', 'Fourteen thousand miles.<br>No hurry.', 38.9 + LATE, 42.7 + LATE],
  ['title', 'The Long<br>Way Home', 48.3 + LATE, 99], ['sub', 'Về nhà mình', 49.5 + LATE, 99],
].map(([k, html, a, b]) => { const el = document.createElement('div'); el.className = 't ' + k; el.innerHTML = html; el.lang = k === 'sub' ? 'vi' : 'en'; document.body.append(el); return { el, a, b }; });

/* ---------- Bilder ---------- */
const T = {}; let mesh = {}, milky;
const tex = (p, m = .01) => ({ tex: G.texture(p.canvas), rect: p.rect.map((v) => v * m) });
const breathe = () => new Promise((r) => setTimeout(r, 0));
async function load() {
  G.noise = noiseTex(gl, 256, rng(77), 4);
  milky = G.milky(700, 750);
  const list = { bridge: () => tex(H.bridge(2.4), .19), city: () => tex(H.city(1.7, 3, false), .25), city2: () => tex(H.city(1.3, 12, true), .30), hill: () => tex(H.mountain(1.4), .45), ship: () => tex(H.freighter(1.7), .1), pier0: () => tex(H.pier(2.4, true)), pier: () => tex(H.pier(1.6, false)), bollard: () => tex(H.bollard(3.2)), woman: () => tex(H.woman(1.6)), arm: () => tex(H.womanArm(1.6)), lamp: () => tex(H.lampPost(1.6)), pole: () => tex(H.pole(1.6)),
    lan0: () => tex(H.silkLantern(2.2, '#ff9a5c', '#d8432c', 0), .0115), lan1: () => tex(H.silkLantern(2.2, '#ffd982', '#f0983a', 1), .0115), lan2: () => tex(H.silkLantern(2.2, '#ffb3ae', '#cf5f78', 2), .0115), basket: () => tex(H.basket(1.5)), roof: () => tex(H.roof(3), 1),
    hull: () => tex(B.hull(2.5)), port: () => tex(B.port(3)), mast: () => tex(B.mast(1.2)), boom: () => tex(B.boom(2)), gaff: () => tex(B.gaff(1.4)), bundle: () => tex(B.bundle(2)), sail: () => tex(B.sailCloth(1.8)), jib: () => tex(B.jibCloth(1.2)), stern: () => tex(B.sternBoat(2)),
    coatA: () => tex(B.coat(3.4, 66, B.PETROL)), coatB: () => tex(B.coat(3.4, 51, B.ROSE)), book: () => tex(B.logbook(5)), mark: () => tex(B.bookmark(5)), duck: () => D.parts(tex) };
  for (const k in list) { T[k] = list[k](); await breathe(); }
  // Netze
  const N = 16, idx = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  mesh = { main: G.mesh(idx), jib: G.mesh(idx), rope: G.mesh(null), line: G.mesh(null, false), stars: G.mesh(null, false), sparks: G.mesh(null, false), coast: G.mesh(null, false), route: G.mesh(null, false), strings: [], N };
  skyMeshes(); await document.fonts.load("500 30px 'Fraunces Variable'").catch(() => {});
}
const sailBuf = new Float32Array(17 * 17 * 7);

/** Band aus Punkten [x,y] mit halber Breite w */
function ribbon(p, w, z = 0) {
  const a = new Float32Array(p.length * 14); let len = 0; const n = p.length; for (let i = 0; i < n; i++) { const q = p[max(i - 1, 0)], r = p[min(i + 1, n - 1)], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1; if (i) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (const s of [0, 1]) a.set([p[i][0] - dy / l * w * (s * 2 - 1), p[i][1] + dx / l * w * (s * 2 - 1), z, len, s * 2 - 1, 1, 1], i * 14 + s * 7); }
  return { a, len };
}
const catenary = (a, b, sag, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - sag * 4 * u * (1 - u)]; });

/* ---------- Himmel: Sterne, Karte, Linie ---------- */
const VP5 = 366, HY5 = 815, geo = (lon, lat) => { const x = 46 + (lon + 32) / 146 * 356, y = 158 + (56 - lat) / 96 * 372; return [x - VP5, HY5 - y]; };
const STOPS = [[109.1, 15.4], [106, 3], [97, -12], [76, -9], [55.5, -4.6], [47, -19], [18.4, -35.5], [-5.7, -16], [-24, 15], [-28, 38.5], [-8, 48.5], [7.9, 54.2]];
const COAST = [
  [[-6, 35.8], [-9.8, 31], [-13, 27.8], [-17, 21], [-17.4, 14.7], [-13.5, 9], [-7.5, 4.4], [2, 6.3], [6, 4.3], [9.5, 3.8], [9, -1], [13.3, -8.7], [12, -15], [14.5, -22.5], [18.3, -34.2], [25.7, -34], [32.5, -28], [35.5, -23.5], [40.5, -15], [39, -7], [43.5, -.5], [51.2, 11.8], [43.2, 11.6], [37.2, 21], [32.6, 29.9]],
  [[32.3, 31.2], [23, 32.5], [19, 30.3], [11, 33.5], [10, 37.2], [-1, 35.7], [-6, 35.8]], [[34.8, 28], [39, 21], [43, 12.8], [52, 16], [59.8, 22.5], [56.4, 26.2], [51.5, 25.5], [48, 30], [57, 25.6], [66.7, 25], [72.7, 19], [77.5, 8.1], [80.3, 13.2], [87, 21.5], [91.8, 22.3], [94.3, 16], [98.5, 12], [100.4, 5.5], [103.8, 1.4], [103.4, 5], [100, 13.4], [105, 8.7], [109.2, 12.2], [106.5, 19], [109, 21.6], [114, 22.4]],
  [[49.3, -12], [50.2, -16], [47.1, -24.9], [44, -24], [44.4, -16.2], [49.3, -12]], [[95.3, 5.5], [100.4, -1], [105.8, -5.9], [106, -6.5], [114.4, -8.7]], [[109, 1.5], [113, 3.2], [117, 7], [118.5, 1], [116, -4], [110.2, -2.8], [109, 1.5]], [[80, 9.6], [81.8, 7], [80.3, 6], [79.8, 8.5]],
  [[-5.6, 36], [-9, 37], [-9.4, 39], [-8.8, 43.2], [-1.5, 43.4], [-1.2, 46], [-4.7, 48.4], [1.6, 50.3], [4.5, 52.4], [8.5, 53.8], [8.2, 57], [10.6, 57.6], [11, 54.3]], [[-5.5, 50.1], [1.3, 51.2], [.2, 53.5], [-3, 56], [-5.5, 57.5], [-3.1, 54.8], [-4.6, 53], [-3, 51.4], [-5.5, 50.1]], [[-5.6, 36], [-.3, 38.7], [3.2, 42], [8.8, 44.4], [12.3, 41.7], [16, 38], [18, 40], [13.7, 43.6], [19.4, 41.8], [22.5, 36.5], [26, 40.4], [27.5, 36.8], [35.8, 36], [34.5, 31.5]],
];
let routePts;
function skyMeshes() {
  const R = rng(2024), S = []; const star = (x, y, m, tone) => abs(x + 146) < 128 && y > 60 && y < 262 ? 0 : S.push(x, y, 0, 2.1 + m * 7.5, R(), tone, .34 + m * 1.2);
  for (let i = 0; i < 5200; i++) { const y = Math.pow(R(), .92) * 1500, m = Math.pow(R(), 11); let x = (R() - .5) * 1700; if (i % 5 < 3) x = y * .20 - 6 + (R() + R() + R() - 1.5) * 190; star(x, y, m * (i % 5 < 3 ? .55 : .9), R()); }
  mesh.stars.set(new Float32Array(S));
  const P = []; for (let i = 0; i < 1500; i++) P.push((R() + R() - 1) * 1.15, 0, R() * 46, .5 + R() * R() * 1.6, R(), R(), 1); mesh.sparks.set(new Float32Array(P));
  // Weg: vom Masttopp über alle Halte bis zum Fenster
  const s5 = [-2, 86]; routePts = sample([s5, [20, 205], [32, 330], geo(...STOPS[0]), ...STOPS.slice(1).map((p) => geo(...p))], 2.5); const rb = ribbon(routePts, 7); for (let i = 3; i < rb.a.length; i += 7) rb.a[i] /= rb.len; mesh.route.set(rb.a);
  const C = [], along = (p) => { let b = 1e9, k = 0; routePts.forEach((q, i) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < b) { b = d; k = i; } }); return rb.a[k * 14 + 3]; };
  for (const c of COAST) for (const p of sample(c.map((q) => geo(...q)), 4.6)) C.push(p[0] + (R() - .5) * 1.8, p[1] + (R() - .5) * 1.8, clamp(along(p) * .8 + R() * .06 - .02), 1.7 + R() * 1.5, R(), R() * .25, .52 + R() * .45);
  for (const q of STOPS) { const p = geo(...q); C.push(p[0], p[1], along(p) - .012, 9.5, R(), 1, 1.15); } mesh.coast.set(new Float32Array(C));
}

/* ---------- Kamerafahrt ---------- */
const boatX = track([24.2, 0], [26, -1.5], [28.5, -7.2], [32, -16]);
const C1 = { // Hafen, Boot, Segel: eine durchgehende Fahrt
  x: track([0, 15.2], [2.6, 17.4], [5.0, 20.6], [6.0, 20.6], [10.6, .1], [11.3, .1], [13.2, .42], [14.6, 1.0], [16.4, 2.42], [17.2, 2.72], [18.5, 3.62], [19.5, 3.62], [22.6, .75], [24.3, .75], [25.7, 1.9], [28.0, -.35]),
  z: track([0, -27.5], [5, -26.5], [10.9, -25.6], [13.3, -6.1], [17.2, -5.7], [19.3, -6.2], [22.8, -27.5], [25.7, -32], [27.8, -26.5], [30.7, -3.6]),
  h: track([0, 4.6], [5, 4.7], [10.8, 4.0], [13.2, 1.62], [17, 1.62], [18.4, 1.9], [19.4, 1.9], [22.8, 2.7], [27.4, 3.0], [30.6, 2.5]),
  vp: track([0, 206], [2.6, 330], [4.8, 540], [6.0, 545], [10.6, 220], [28, 220]),
  hy: track([0, 534], [5, 520], [10.6, 505], [13.2, 486], [16.8, 486], [18.4, 372], [19.4, 372], [22.6, 545], [27.4, 560], [30.7, -330]),
};
const N = NIGHT, C2 = { // offene See: erst dicht hinter dem Heck (Ente), dann weit zurück
  d: track([30.4, 11], [32.6, 8.7], [34.4, 8.0], [39.6, 7.7], [40.6, 9.5], [37.6 + N, 44], [43 + N, 53], [46.5 + N, 60], [53 + N, 61]), h: track([30.4, 2.4], [34.4, 1.9], [39.8, 1.8], [37.6 + N, 4.2], [46 + N, 4.6]),
  hy: track([30.4, -420], [31.4, -400], [34.3, 575], [39.7, 590], [37.8 + N, 520], [42.6 + N, 527], [47.2 + N, HY5]), vp: track([30.4, 220], [39.7, 220], [38 + N, 214], [42.6 + N, 218], [47.2 + N, VP5]), x: track([30.4, .5], [34, .80], [39.7, .84], [38 + N, 0]),
};
const raise = track([20.7, .02], [21.4, .16], [22.1, .42], [22.9, .80], [23.7, 1]), jibUp = track([23.3, 0], [24.6, 1]), fill = track([24.0, 0], [24.7, 1.12], [25.3, .94], [26, 1.0]), nightT = track([29.0, 0], [30.6, 1]), dawnT = track([20.0, 0], [27.6, 1]);
/** Uhr der Wellen: läuft gleichmäßig weiter, während die Handlung beim Ruf langsamer geht. */
let clk = 0; const held = (T) => { const u = T - 24.2, r = (x) => x <= 0 ? 0 : x < 1 ? x * x / 2 : x - .5; return .62 * (r(u) - r(u - HOLD / .62)); };
const pulse = (t, a, b, s = .4) => smooth(a, a + s, t) * (1 - smooth(b - s, b, t));

/* ---------- Hafenwelt ---------- */
const AMB = [.80, .74, .86];
const LANTERNS = []; { const R = rng(6); for (let s = 0; s < 8; s++) for (let i = 0; i < 4; i++) LANTERNS.push({ s, u: (i + .5) / 4, k: (s * 4 + i * 2 + (i > 1)) % 3, p: R() * 6, w: R() }); }
const span = (s) => [[6.1 + s * 4, s ? 3.88 : 4.2], [10.1 + s * 4, 3.88]], hang = (s, u) => { const [a, b] = span(s); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - .42 * 4 * u * (1 - u)]; };
function harbour(t, cam, night, refl) {
  const deep = 0, dawn = dawnT(t), back = 230 * smooth(23.6, 31, t), blur = 2.7 * smooth(11.2, 13.2, t) * (1 - smooth(19.6, 22.4, t)), dim = 1 - .55 * night;
  const hz = (a) => [.80 + .17 * dawn, .53 + .20 * dawn, .53 + .08 * dawn, clamp(a + dawn * .10)], amb = (k) => [k * dim * (1 + .12 * dawn), k * dim * (.99 + .07 * dawn), k * dim];
  const o = (h, x = {}) => ({ haze: hz(h + deep * .22), blur, amb: amb(1), ...x });
  G.sprite(T.hill, -390, 0, 760 + back, o(.10)); G.sprite(T.city2, -70, 0, 560 + back, o(.16)); G.sprite(T.city, -44, 0, 440 + back, o(.03, { glow: .10 }));
  G.glow(35, 14, 185 + back, 150, 62, [1, .62, .26], .20 * dim, 1.7);
  const bx = -1.2 - 470 * .19;
  if (!refl) G.sprite(T.bridge, bx + .3, -.2, 183 + back, { a: .35, amb: [.2, .1, .05], blur: 4 });
  G.sprite(T.bridge, bx, 0, 180 + back, { blur, amb: (refl ? [1.12, .72, .40] : [1.03, .95, .84]).map((v) => v * dim), glow: refl ? .04 : .20 + .04 * sin(clk * 1.1), run: .085, runF: 21, runP: clk * 1.5, haze: hz(deep * .25) });
  if (refl) G.sprite(T.bridge, bx, 0, 179.9 + back, { blur: 2, amb: [.34, .15, .03], add: true });
  const sx = -90 - clk * 2.2; if (t < 27) { G.sprite(T.ship, sx, .02 * sin(t), 232 + back, { blur, amb: amb(1), glow: .10, haze: hz(.05 + deep * .3) }); if (!refl && blur < 1) shipFoam(sx, 232 + back); }
  // Dunst über dem Wasser
  if (!refl) for (let i = 0; i < 4; i++) G.glow(-90 + i * 75 + 9 * sin(clk * .11 + i * 2), 2, 178 + back - i * 6, 85, 5.5, [.95, .66, .58], .13 * dim, 1.6);

  // Steg
  const flick = (p) => 1 + .05 * sin(clk * 7.1 + p) + .04 * sin(clk * 11.3 + p * 2.7);
  const vis = (x, z, r) => abs(cam.vp - 220 + 1000 * (x - cam.x) / (z - cam.z)) < 230 * span0 + r * 1000 / max(z - cam.z, .5);
  const lampW = { x: 6.1, y: 3.9 }, pl = lampsArr([[lampW.x, 3.2, 3.2, .85 * flick(1)], [10.4, 3, 3.6, .5], [cam.x + 1, 3.2, 5, .22]]);
  const fog = hz(.02 + deep * .18);
  if (cam.z < -.6) {
    for (let i = 9; i >= 0; i--) { const x = 4.45 + i * 4; if (vis(x + 2, 1, 2.6)) G.sprite(i ? T.pier : T.pier0, x, 0, .55, { amb: AMB.map((v) => v * .92 * dim), lamps: pl, water: true, caus: .28 * dim, haze: fog, rim: [.42, .24, .20, 4] }); }
    if (vis(lampW.x, .6, 1)) { G.glow(lampW.x, 3.9, .7, 2.6, 2.4, [1, .68, .34], .42 * flick(1) * dim, 2.2); G.sprite(T.lamp, lampW.x, 1.06, .6, { amb: AMB, glow: .12, rim: [.5, .3, .22, 3] }); }
    for (let i = 1; i < 9; i++) { const x = 6.1 + i * 4; if (vis(x, .6, .4)) G.sprite(T.pole, x, 1.06, .6, { amb: AMB, lamps: lampsArr([[x - .8, 3.3, 1.5, .9], [x + .8, 3.3, 1.5, .9]]) }); }
    for (let s = 0; s < 8; s++) { const [a] = span(s); if (!vis(a[0] + 2, .6, 2.6)) continue; mesh.strings[s] ??= G.mesh(null, false).set(ribbon(catenary(...span(s), .42), .021).a); G.drawMesh(mesh.strings[s], 0, 0, .6, { kind: [1, 60, 0, 0], a: .85, tint: [.34, .22, .24, 1], amb: [1, .9, .9] }); }
    for (const l of LANTERNS) { const [x, y] = hang(l.s, l.u); if (!vis(x, .6, .7)) continue; const w = .07 * sin(clk * (1.05 + l.w * .4) + l.p) + .03 * sin(clk * 2.3 + l.p * 2), f = flick(l.p * 5); G.glow(x + sin(w) * .35, y - .35, .58, .95, .95, l.k === 1 ? [1, .72, .32] : l.k ? [1, .50, .42] : [1, .46, .24], .34 * f * dim, 2.3); if (!refl) G.sprite(T['lan' + l.k], x, y, .57, { rot: w, amb: [f, f, f], glow: .10 }); }
    if (vis(17.6, -4, 1.2)) { const b = .03 * sin(clk * 1.3); G.sprite(T.basket, 17.6, b, -4, { rot: .03 * sin(clk * .9), amb: AMB, water: true, lamps: lampsArr([[17.2, .8, 1.2, .9], [18.4, 2.5, 3, .5]]), rim: [.5, .3, .22, 4] }); G.glow(17.25, .72 + b, -4.05, .9, .8, [1, .62, .3], .5 * flick(3), 2.2); G.sprite(T.lan1, 17.25, 1.02 + b, -4.02, { sx: .62, sy: .62, rot: .06 * sin(clk * 1.6), glow: .1 }); }
    if (vis(5.38, .5, .5)) { // die Frau, die ihnen das Boot verkauft hat, winkt gemütlich
      const wv = smooth(22.3, 23.2, t), br = 1 + .006 * sin(clk * 1.7), ll = lampsArr([[6.1, 3.2, 3, .85]]), wo = { amb: AMB.map((v, i) => lerp(v, [1.05, .95, .88][i], dawn)), lamps: ll, rim: [.6, .38, .26, 3] };
      G.sprite(T.arm, 5.38 + .15, 1.06 + 1.17 * br, .52, { ...wo, rot: lerp(-2.7, -.18 + .26 * sin(clk * 4.1), wv) }); G.sprite(T.woman, 5.38, 1.06, .5, { ...wo, sy: br, rot: .012 * sin(clk * 1.1) }); }
    if (vis(4.8, .5, .3)) G.sprite(T.bollard, 4.80, 1.07, .4, { amb: AMB, lamps: lampsArr([[4.12, 1.7, 1.3, .7], [6.1, 3.2, 3, .7]]), rim: [.6, .36, .24, 4] });
  }
  sideBoat(t, cam, night, refl, flick);
}
let span0 = 1, lastT = -1, tick = 0, tl = 0;
const lampBuf = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(12)); let lampI = 0;
const lampsArr = (l) => { const b = lampBuf[lampI++ % 6]; b.fill(0); l.forEach((v, i) => b.set(v, i * 4)); return b; };
function shipFoam(x, z) { G.glow(x + 1, .3, z - .1, 9, .8, [.9, .75, .7], .35, 2); }

/* ---------- Boot von der Seite ---------- */
function sideBoat(t, cam, night, refl, flick) {
  const go = smooth(24.3, 26.5, t), bx = boatX(t), by = .020 * sin(clk * 1.25) + .012 * sin(clk * 2.1 + 1) + go * .025 * sin(clk * 1.9), heel = .010 * sin(clk * 1.05) - .012 * go + go * .012 * sin(clk * 1.5), lean = 1 - .05 * smooth(24.2, 25.4, t);
  const z = 0, dim = 1 - .45 * night, dawn = dawnT(t), amb = [lerp(lerp(AMB[0], 1.03, dawn), .42, night), lerp(lerp(AMB[1], .92, dawn), .52, night), lerp(lerp(AMB[2], .86, dawn), .66, night)], at = (x, y) => [bx + x * cos(heel) - y * sin(heel), by + x * sin(heel) + y * cos(heel)];
  if (!(abs(cam.vp - 220 + 1000 * (bx - .7 - cam.x) / (z - cam.z)) < 230 * span0 + 5200 / (z - cam.z))) return;
  const lx = at(4.12, 1.69), px = at(-.3, 1.31), jl = clamp(1 - (4 - bx) / 14 + .29), lamps = lampsArr([[lx[0], lx[1], 1.9, .58 * flick(2)], [px[0], px[1] - .1, .62, .75], [6.1, 3.2, 5, .55 * jl]]), rim = [.62 * dim, .36 * dim, .28 * dim, 5];
  const ra = refl ? 1 - smooth(28.5, 29.7, t) : 1, base = { rot: heel, amb, lamps, rim, a: ra };
  const r = raise(t), fl = fill(t), J = jibUp(t);
  // Takelage und Segel stehen hinter Kajüte und Rumpf
  G.sprite(T.mast, bx, by, z + .02, { ...base, lamps: undefined, amb: amb.map((v) => v * 1.12), rim: undefined, sy: lean });
  if (J > .02) sailMesh('jib', jibShape(t, J, fl), bx, by, z, heel, lean, amb, lamps, night, ra);
  const [mx, my] = at(-.87, 2.28), sheet = .02 * sin(clk * 1.7) * go;
  if (r > .03) sailMesh('main', mainShape(t, r, fl), bx, by, z, heel, lean, amb, lamps, night, ra);
  if (!refl && dawn > .05 && r > .5) { const d = -.02 - cam.z, k = d / 1000, X = cam.x + (232 - cam.vp) * k, Y = cam.h + lerp(-46, 84, dawn) * k; const on = smooth(-.9, .3, X - (bx - .87)) * (1 - smooth(2.9, 3.9, X - bx)) * (1 - night) * smooth(.05, .5, dawn); if (on > .01) { G.glow(X, Y, z - .001, 128 * k, 150 * k, [1, .56, .28], .30 * on, 1.7); G.glow(X, Y, z - .002, 34 * k, 34 * k, [1, .78, .56], .42 * on, 2); } }
  { const a = lerp(.045, .62, smooth(.45, 1, r)), y = lerp(2.60, 7.0, r) * lean, g = at(-.87, y); G.sprite(T.gaff, g[0], g[1], z, { ...base, rot: heel + a, rim: [.4, .24, .2, 2] }); }
  G.sprite(T.boom, mx, my, z - .01, { ...base, rot: heel + sheet, rim: [.4, .24, .2, 2] });
  if (r < .97) G.sprite(T.bundle, mx + .05, my + .06, z - .02, { ...base, rot: heel, sy: lerp(1, .22, smooth(0, 1, r)), a: 1 - smooth(.85, .97, r), rim: [.5, .32, .26, 4] });
  // Rumpf
  G.sprite(T.hull, bx, by, z - .03, { ...base, water: true, caus: refl ? 0 : .5 * dim });
  if (go > .01) G.foam(bx, z - .032, go * (1 + .12 * sin(clk * 1.9)), -bx, night, [lerp(.98, .40, night), lerp(.84, .96, night), lerp(.82, .92, night)]);
  const p = 1 + .03 * sin(clk * 1.9); G.sprite(T.port, bx, by, z - .035, { rot: heel, amb: [p, p, p], glow: .10 }); G.glow(px[0], px[1], z - .036, .95, .85, [1, .66, .30], .30 * p, 2.3);
  // Mäntel, Becherdampf
  if (cam.z > -40) {
    const sw = (k) => .022 * sin(clk * 1.35 + k) + .010 * sin(clk * 2.2 + k * 2) - heel; { const q = at(.46, 1.485), q2 = at(.985, 1.485); G.sprite(T.coatA, q[0], q[1], z - .04, { ...base, rot: sw(0) }); G.sprite(T.coatB, q2[0], q2[1], z - .04, { ...base, rot: sw(.9) }); }
    if (!refl && t > 11.5 && t < 21) for (const [x, y, k] of [[1.66, 1.50, 0], [1.95, 1.43, 2]]) for (let i = 0; i < 5; i++) { const u = (clk * .22 + i / 5 + k * .37) % 1, q = at(x + .035 * sin(u * 7 + k + clk * .5) * u, y + u * .34); G.glow(q[0], q[1], z - .05, .030 + u * .075, .045 + u * .10, [.98, .86, .78], .26 * sin(u * PI), 1.4); }
    book(t, at, z, heel, lamps, amb);
  }
  G.glow(lx[0], lx[1], z - .06, 1.5, 1.4, [1, .66, .32], .46 * flick(2), 2.4); G.glow(lx[0], lx[1], z - .061, .30, .30, [1, .9, .7], .5, 2);
  mooring(t, at, z, amb, lamps);
}
/** Das alte Logbuch auf dem besten Platz; das Lesebändchen weht, sobald die Leine fällt etwas stärker */
function book(t, at, z, heel, lamps, amb) {
  const o = { amb: amb.map((v) => .28 + v * .72), lamps }, p = at(2.68, 1.385), gust = .5 + .9 * smooth(17.3, 18.2, t) * (1 - smooth(19.6, 21, t)), b = at(2.58, 1.395);
  G.sprite(T.book, p[0], p[1], z - .05, { ...o, rot: heel - .055, rim: [.5, .3, .22, 3] }); G.sprite(T.mark, b[0], b[1], z - .052, { ...o, rot: .10 * sin(clk * 1.3) * gust + .05 * sin(clk * 3.1) * gust, skew: .16 * sin(clk * 2.1 + 1) * gust });
}
const DROP = 17.75, HIT = DROP + .62;
function mooring(t, at, z, amb, lamps) {
  if (t > 21.8) return; const a = at(3.88, 1.28), b = [4.78, 1.42]; let P;
  if (t < DROP) P = catenary(a, b, .20 + .015 * sin(clk * 1.3));
  else { const u = t - DROP, up = smooth(0, .2, u), f = max(0, u - .16), end = [lerp(4.78, 4.36, clamp(f / .46)), max(-.02, 1.42 + .16 * up - 6.6 * f * f)], pull = smooth(19.2, 21.6, t); const e = [lerp(end[0], a[0] + .08, pull), lerp(end[1], a[1] - .12, pull)]; P = catenary(a, e, lerp(.20 + .18 * sin(clamp(u / .6) * PI), .02, smooth(.5, 1.2, u)) * (1 - pull)); if (e[1] <= 0) P = P.map(([x, y]) => [x + .06 * sin(y * 5 + clk * 1.6) * (1 - y / a[1]), y]); }
  mesh.rope.set(ribbon(P, .017).a); G.drawMesh(mesh.rope, 0, 0, z - .08, { kind: [1, 105, 0, 0], tint: [.98, .82, .60, 1], amb, lamps });
  if (t < DROP + .12) { const y = 1.40; mesh.rope.set(ribbon([[4.68, y - .01], [4.72, y - .035], [4.80, y - .045], [4.88, y - .035], [4.92, y - .01]], .017).a); for (const d of [0, .032]) G.drawMesh(mesh.rope, 0, d, z - .05, { kind: [1, 105, 0, 0], tint: [.98, .82, .60, 1], amb, lamps }); }
}

/* ---------- Tuch ---------- */
function mainShape(t, r, fl) {
  const a = lerp(.045, .62, smooth(.45, 1, r)), y0 = 2.36, yT = lerp(2.58, 6.96, r), cs = cos(a), sn = sin(a), vis = clamp((yT - y0) / 4.6), loose = clamp(1 - fl) * smooth(.05, .4, r);
  return (u, v) => { // u nach achtern, v nach unten
    const lx = -.87, ly = lerp(yT - .05, y0, v), rx = lerp(-.87 + 3.5 * cs, 3.42, v), ry = lerp(yT - .05 + 3.5 * sn, y0, v); let x = lerp(lx, rx, u), y = lerp(ly, ry, u);
    const w1 = sin(u * 5.2 - clk * 8.3 + v * 2.2), w2 = sin(u * 9.1 - clk * 12.7 + v * 4.1), amp = loose * u * (.35 + .65 * sin(PI * min(1, v * 1.02)));
    x += .13 * w1 * amp + .40 * fl * sin(PI * v) * u * u; y += .07 * w2 * amp - fl * .40 * sin(PI * u) * (.35 + .65 * sin(PI * v)) - .10 * sin(PI * u) * v;
    // Helligkeit aus der Wölbung
    const belly = fl * (.40 * cos(PI * Math.pow(u, .72)) + .10 * cos(PI * v)), flap = amp * (.20 * cos(u * 5.2 - clk * 8.3 + v * 2.2) + .12 * cos(u * 9.1 - clk * 12.7 + v * 4.1)), fold = (1 - vis) * .16 * sin(v * vis * 34 + u * 2.2) * smooth(.2, 1, v) + (1 - fl) * .05 * sin(u * 26 + v * 3) * (1 - v), draw = fl * .035 * sin((u + v * .55) * 17) * exp(-3 * abs(u + v * .55 - 1.05));
    return [x, y, u, v * vis, .97 + belly * .62 + flap + fold + draw - .10 * v * (1 - fl), clamp(.25 + .75 * v + .2 * u)];
  };
}
function jibShape(t, J, fl) {
  const tk = [-5.42, 1.60], hd = [lerp(-5.3, -1.04, J), lerp(1.75, 7.55, J)], cl = [lerp(-4.6, -1.25, J), lerp(1.55, 2.25, J)], loose = clamp(1 - fl * .97);
  return (u, v) => { const lx = lerp(hd[0], tk[0], v), ly = lerp(hd[1], tk[1], v), rx = lerp(hd[0] + .05, cl[0], v), ry = lerp(hd[1], cl[1], v), w = sin(u * 5 - clk * 9 + v * 3) * loose * u * v; return [lerp(lx, rx, u) + .10 * w + .24 * fl * u * sin(PI * v) * .8, lerp(ly, ry, u) - .24 * fl * sin(PI * u) * v, u, v, .95 + fl * .22 * cos(PI * Math.pow(u, .75)) + w * .2 + (1 - J) * .2 * sin(v * 30), clamp(.2 + .8 * v)]; };
}
function sailMesh(k, f, x, y, z, rot, lean, amb, lamps, night, al) {
  const N = mesh.N, key = lastT; let i = 0; if (mesh[k].key !== key) { mesh[k].key = key; for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const p = f(a / N, b / N); sailBuf[i++] = p[0]; sailBuf[i++] = p[1] * lean; sailBuf[i++] = b / N; sailBuf[i++] = p[2]; sailBuf[i++] = p[3]; sailBuf[i++] = p[4]; sailBuf[i++] = p[5]; }
  mesh[k].set(sailBuf); }
  G.drawMesh(mesh[k], x, y, z, { rot, a: al, tex: T[k === 'main' ? 'sail' : 'jib'].tex, amb: [lerp(lerp(.84, .95, dawnT(tl)), .46, night), lerp(lerp(.78, .80, dawnT(tl)), .54, night), lerp(lerp(.80, .84, dawnT(tl)), .66, night)], lamps, back: [lerp(.62, .70, dawnT(tl)), lerp(.38, .42, dawnT(tl)), lerp(.17, .27, dawnT(tl)), (.44 + .14 * dawnT(tl)) * (1 - night)] });
}

/* ---------- Offene See ---------- */
function openSea(t, cam, refl) {
  const m = t - NIGHT, kz = cam.bz, bob = .05 * sin(clk * .9) + .03 * sin(clk * 1.7), rot = .018 * sin(clk * .75) + .010 * sin(clk * 1.3), calmS = lerp(1, .62, smooth(44, 47, m)), lit = 1 + .05 * sin(clk * 6.3) + .03 * sin(clk * 9.7);
  G.points(mesh.stars, [0, refl ? .72 : 1, refl ? .5 : 1, 0]);
  if (m > 44.5 && !refl) { const pr = lerp(0, 1.01, smooth(45.2, 50.6, m)); G.points(mesh.coast, [2, pr * .98, smooth(45, 46.5, m), 0]); G.drawMesh(mesh.route, 0, 0, 0, { kind: [2, pr, 1 - smooth(50.3, 51.4, m), 0], tint: [1, .85, .60, 1], a: .92 });
    const on = smooth(49.4, 51.6, m); if (on > 0) { const [hx, hy] = geo(9.6, 56.4), S = 1000, D = S * 1, w = (v) => v * D / 1000; const X = cam.x + w(hx), Y = cam.h + w(hy); G.glow(X, Y + 4, cam.z + D, 74, 62, [1, .70, .34], .30 * on * (1 + .04 * sin(clk * 2)), 2.2); G.sprite(T.roof, X, Y - 8, cam.z + D, { sx: .46, sy: .46, a: smooth(49.8, 52, m), amb: [.62, .72, .82], lamps: lampsArr([[X, Y + 4, 20, .9 * on]]) }); G.glow(X, Y + 4.5, cam.z + D, 15, 15, [1, .84, .5], .85 * on, 2.2); } }
  // Sternschnuppe
  { const u = (m - 37.7) / .85; if (u > 0 && u < 1 && !refl) { const x = -120 + 190 * u, y = 395 - 74 * u, D = 1000; for (let i = 0; i < 12; i++) G.glow(cam.x + x - i * 6.5, cam.h + y + i * 2.5, cam.z + D, 5 - i * .28, 4 - i * .22, [.9, .96, 1], (1 - i / 12) * .55 * sin(u * PI), 2); } }
  const near = 1 - smooth(40.2, 44, t), L = [[1.2, 1.72 + bob, lerp(2.4, 1.25, near), lerp(.55, .92, near) * lit], [0, 1.4 + bob, lerp(1.7, .8, near), lerp(.30, .42, near)], [lerp(-.6, .7, near), 2.9 + bob, lerp(4.2, 2.6, near), lerp(.30, .26, near) * lit]], AM = [.52 * calmS + .1, .56 * calmS + .1, .66 * calmS + .1].map((v, i) => v * lerp(1, [.42, .54, .74][i], near));
  G.glow(0, 3.6 + bob, kz + .1, 8, 6.4, [1, .62, .34], .10 * lit * (1 - .6 * near), 1.8);
  G.sprite(T.stern, 0, bob, kz, { rot, a: refl ? lerp(.35, 1, smooth(32.5, 35, t)) : 1, skew: .015 * sin(clk * .9), amb: AM, lamps: lampsArr(L), rim: [.16, .30, .38, 3], glow: .03 });
  duck(t, kz, bob, rot, L);
  G.glow(1.2, 1.64 + bob, kz - .4, 2.6, 2.4, [1, .66, .32], lerp(.62, .26, near) * lit, 2.4); G.glow(1.2, 1.64 + bob, kz - .4, .42, .42, [1, .92, .7], lerp(.8, .4, near), 2); G.glow(0, 1.25 + bob, kz - .1, 1.0, 1.1, [1, .64, .3], lerp(.34, .16, near), 2.2);
  G.glow(0, 9.72 + bob, kz - .1, .55, .55, [1, .92, .74], .8, 2.4);
}

/** Die Ente bleibt nicht: anfliegen, bremsen, umsehen, weiter. Zeiten in t */
const LAND = 35.9, LEAVE = 39.7, DK = 1.18, PERCH = [.44, .985];
const DU = { x: track([32.6, -11], [34.1, -4.2], [35.0, -1.35], [35.55, -.02], [LAND, .44]), y: track([32.6, 4.2], [34.1, 2.35], [35.0, 1.42], [35.6, 1.50], [LAND, 1.17]), z: track([34.1, -2.8], [LAND, -.3]), th: track([34.1, .02], [35.0, .10], [35.5, .80], [LAND, .62], [36.15, -.02], [36.45, .34], [36.8, .20], [39.2, .20], [39.55, .02], [LEAVE, .55], [40.1, .72], [40.9, .48], [42.4, .30]),
  ax: track([LEAVE, .44], [40.1, .80], [40.7, 1.9], [41.6, 3.9], [43, 6.0], [45, 8.4]), ay: track([LEAVE, 1.17], [40.1, 1.82], [40.7, 2.75], [41.6, 5.0], [43, 11.5], [45, 24]), az: track([LEAVE, -.3], [40.7, -.25], [41.6, 4], [43, 22], [45, 58]) };
const LOOK = [[36.75, 1], [37.35, 0], [37.95, -1], [38.75, 1]]; // ruckartig, wie Enten schauen
function duck(t, kz, bob, rot, L) {
  if (t < 32.6 || t > 45.2) return; const on = t >= LAND && t < LEAVE, away = t >= LEAVE, bx = (x, y) => [x * cos(rot) - y * sin(rot), bob + x * sin(rot) + y * cos(rot)];
  const crouch = smooth(39.2, 39.55, t) * (1 - smooth(39.55, LEAVE, t)), foot = bx(...PERCH), dip = .035 * exp(-(t - LAND) * 7) * (on ? 1 : 0), hop = away ? [DU.ax(t), DU.ay(t)] : on ? bx(PERCH[0], PERCH[1] + .16 * DK - .045 * crouch - dip) : [DU.x(t), DU.y(t)];
  if (!on) { const w = away ? 1 - smooth(LEAVE, LEAVE + .3, t) : smooth(LAND - .3, LAND, t), p = bx(PERCH[0], PERCH[1] + .16 * DK); hop[0] = lerp(hop[0], p[0], w); hop[1] = lerp(hop[1], p[1], w); }
  let look = 1; for (const [a, v] of LOOK) if (t >= a) { const i = LOOK.findIndex((q) => q[0] === a), from = i ? LOOK[i - 1][1] : 1; look = lerp(from, v, smooth(a, a + .13, t)); }
  const open = on ? 1 - smooth(LAND + .30, LAND + .72, t) + smooth(39.42, 39.66, t) : 1, beat = sin((t - LAND) * 2 * PI * (away ? 4.6 : 5.2)), brake = pulse(t, 35.2, LAND + .35, .25);
  const wing = on ? (t < 38 ? lerp(.92, .5, smooth(LAND + .2, LAND + .7, t)) + .22 * beat * (1 - smooth(LAND + .1, LAND + .45, t)) : .95) : clamp(.18 + .22 * brake + .92 * beat, -1, 1.05), fly = away ? smooth(LEAVE, LEAVE + .28, t) : 1 - smooth(35.22, 35.56, t);
  const wag = on ? .16 * sin((t - 36.95) * 34) * pulse(t, 36.95, 37.5, .12) : 0, nod = on ? 1.6 * pulse(t, 38.2, 38.5, .12) - 1.4 * pulse(t, 38.95, 39.4, .15) + 5 * crouch : 0, far = away ? smooth(41, 43.5, t) : 0;
  D.draw(G, T.duck, { x: hop[0], y: hop[1], z: kz + (away ? DU.az(t) : on ? -.3 : DU.z(t)), foot: on ? foot[1] : hop[1] - .16 * DK, th: DU.th(t) + (on ? rot : 0), k: DK, wing, open, fly, look, nod, tip: on ? .06 * sin(t * 2.3) : 0, wag, stand: on ? 1 : away ? 1 - smooth(LEAVE + .05, LEAVE + .35, t) : smooth(LAND - .12, LAND, t), reach: away ? 0 : smooth(35.1, 35.4, t) * (1 - smooth(LAND - .05, LAND + .15, t)), a: smooth(32.6, 33, t) * (1 - smooth(44.2, 45.2, t)) },
    { amb: [.50, .60, .78].map((v) => v * lerp(1, .8, far)), lamps: lampsArr(L), rim: [.26, .42, .54, 2.5] });
}

/* ---------- Bild ---------- */
let W = 0, HH = 0, RW = 0, RH = 0, S = 1, S1 = 1, S5 = 1, half = null;
function resize() {
  const w = innerWidth, h = innerHeight; if (w === W && h === HH) return; W = w; HH = h; const k = min(2, RENDER_SCALE); RW = canvas.width = Math.round(w * k); RH = canvas.height = Math.round(h * k);
  S1 = max(h / 956, min(w / 440, h / 700)); S5 = min(S1, h / 905); /* die Karte passt immer ganz ins Bild */ half?.free(); half = G.target(Math.ceil(RW * .42), Math.ceil(RH * .42), true);
}
function world(t, second) {
  if (!second) { const off = smooth(24.6, 27.6, t) * 1.3 + smooth(27.8, 30.6, t) * 6.5; return { x: C1.x(t) + boatX(t) + off, z: C1.z(t), h: C1.h(t), vp: C1.vp(t), hy: C1.hy(t), bz: 0 }; }
  const bz = (t - 30) * 2.1; return { x: C2.x(t), z: bz - C2.d(t), h: C2.h(t), vp: C2.vp(t), hy: C2.hy(t), bz };
}
function drawWorld(t, second, fb) {
  lastT = ++tick; tl = t; S = second ? lerp(S1, S5, smooth(43.2 + N, 47.2 + N, t)) : S1; span0 = W / S / 440;
  const c = world(t, second), night = second ? 1 : nightT(t), deep = second ? 0 : dawnT(t);
  const mk = (r, f, b) => ({ fb: b, res: r, view: [S, W, HH, clk], cam: [c.x, c.h, c.z, 1000], pan: [c.vp, c.hy, night, deep], flip: f });
  const milk = second ? lerp(.8 + .42 * smooth(34, 38 + N, t), .46, smooth(43.6 + N, 47.5 + N, t)) : .8, sky = [milk, 1 - .3 * deep, .92, 0];
  const bottom = 478 + HH / S / 2, top = 478 - HH / S / 2, scene = (r) => second ? openSea(t, c, r) : harbour(t, c, night, r);
  if (c.hy < bottom - 1) { G.begin(mk([half.w, half.h], -1, half.fb)); G.sky(milky, [sky[0] * 1.7, sky[1], sky[2], 1]); scene(true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, half.tex); gl.generateMipmap(gl.TEXTURE_2D); }
  G.begin(mk([RW, RH], 1, fb ?? null));
  if (c.hy > top) G.sky(milky, sky); else { gl.disable(gl.BLEND); }
  if (second && c.hy > top) { G.points(mesh.stars, [0, 0, 0, 0]); }
  if (c.hy < bottom - 1) {
    const go = smooth(24.4, 27, t), a = t - HIT, rg = !second && a > 0 && a < 5 ? [4.36, -.12, a, 1 - smooth(3.4, 5, a), 4.36, -.12, max(a - .38, 0), a > .38 ? .7 * (1 - smooth(3.4, 5, a)) : 0] : [0, 0, 0, 0, 0, 0, 0, 0];
    const bio = second ? 1 : smooth(29.1, 30.5, t), chop = second ? lerp(.62, .25, smooth(33, 38, t)) : lerp(.50, .62, smooth(24, 27, t)) + .22 * pulse(t, 12, 20.5, 1.5);
    G.sea(half.tex, { sea: [chop, bio, 0, 1], boat: second ? [0, c.bz, 0, -1] : [boatX(t), 0, 1, 0], wake: [second ? lerp(.5, 1, smooth(39.8, 44, t)) : go, second ? c.bz : -boatX(t), second ? .30 : lerp(.95, .35, bio), 0], ring: rg, glow: second ? [.7, c.bz - 1.5, 3.4, .55] : [lerp(5.4, boatX(t) + 4.2, go), -1.3, 3.2, .42 * (1 - night)] });
  }
  G.blend(true); if (second && c.hy < bottom - 40) { const d = c.bz - c.z, k = 1000 / d; G.points(mesh.stars, [0, .9 * smooth(33, 37, t), 1, 0], [c.vp * 0 - k * .4, k * 5, k * 8, 1], -1); }
  scene(false);
  if (second && c.hy < bottom - 1) G.points(mesh.sparks, [1, 1.0 * smooth(30.4, 31.4, t), c.bz, 0], [0, 0, c.bz, 46]);
}
let spare = null;
function frame(t) {
  resize(); const X0 = 30.3, X1 = 31.5; // Überblendung im dunklen, leuchtenden Wasser
  drawWorld(t, t >= X1); if (t > X0 && t < X1) over(t, smooth(X0, X1, t), true);
  const f = max(1 - smooth(-.1, 1.5, t), 0); fade.style.opacity = f.toFixed(3);
}
/** ein zweites Bild mit Deckkraft a darüberlegen */
function over(t, a, second = t > 31) {
  if (!spare || spare.w !== RW || spare.h !== RH) { spare?.free(); spare = G.target(RW, RH, false); } drawWorld(t, second, spare.fb); gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.begin({ fb: null, res: [RW, RH], view: [S, W, HH, t], cam: [0, 0, 0, 1], pan: [0, 0, 0, 0], flip: 1 }); G.blit(spare.tex, a);
}
const fade = document.createElement('div'); fade.style.cssText = 'position:fixed;inset:0;background:#10232c;opacity:0;pointer-events:none'; canvas.after(fade);
function texts(t) { for (const x of TEXT) { const { el, a, b } = x, out = t <= a || t >= b; if (out && x.out) continue; x.out = out; const o = smooth(a, a + .9, t) * (1 - smooth(b - .7, b, t)); el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${((1 - smooth(a, a + 1.1, t)) * 10).toFixed(2)}px)`; } }
function renderAt(t) {
  const T = clamp(t, 0, DURATION); clk = T; t = T - held(T);
  if (calm) { // ruhige Fassung: je Einstellung ein Standbild, dazwischen eine weiche Überblendung
    let k = 0; while (k < STILLS.length - 1 && T >= STILLS[k + 1][0]) k++; const [a, x] = STILLS[k], u = smooth(a, a + 1.2, T); clk = x;
    if (k && u < 1) { frame(STILLS[k - 1][1]); over(x, u); } else { frame(x); if (!k) fade.style.opacity = (1 - u).toFixed(3); } texts(T); return;
  }
  frame(t); texts(T);
}

const title = TEXT.slice(-2).map((x) => x.el), place = () => { resize(); const s = S5, y = (v) => innerHeight / 2 + (v - 478) * s; title[0].style.fontSize = 46 * s + 'px'; title[1].style.fontSize = max(12, 21 * s) + 'px'; title[0].style.top = y(572) + 'px'; title[1].style.top = y(572) + title[0].offsetHeight + 10 * s + 'px'; };
const ready = load().then(() => { place(); addEventListener('resize', place); });
window.film = { gl, duration: DURATION, shots, ready, renderAt };
ready.then(() => {
  if (capture) return; let t0 = performance.now(); addEventListener('pointerdown', () => { t0 = performance.now(); });
  const loop = (n) => { renderAt((n - t0) / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
});
