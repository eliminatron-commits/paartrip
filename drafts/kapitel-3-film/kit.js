// Malwerkzeug auf Canvas 2D: kurze Befehle für Flächen, Striche, Verläufe und weiche Schatten.
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };

/** Zeichenfläche; Koordinaten x0..x1, y0..y1 (y nach unten), s Pixel je Einheit. */
export function paint(x0, y0, x1, y1, s, fn) {
  const c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * s); c.height = Math.ceil((y1 - y0) * s);
  const g = c.getContext('2d'); g.scale(s, s); g.translate(-x0, -y0); g.lineCap = g.lineJoin = 'round';
  const col = (f) => (typeof f === 'string' ? f : f);
  const K = {
    g, s,
    lg(ax, ay, bx, by, ...st) { const q = g.createLinearGradient(ax, ay, bx, by); st.forEach((c, i) => Array.isArray(c) ? q.addColorStop(c[0], c[1]) : q.addColorStop(i / (st.length - 1), c)); return q; },
    rg(x, y, r, ...st) { const q = g.createRadialGradient(x, y, 0, x, y, r); st.forEach((c, i) => Array.isArray(c) ? q.addColorStop(c[0], c[1]) : q.addColorStop(i / (st.length - 1), c)); return q; },
    f(d, fill, a = 1) { g.globalAlpha = a; g.fillStyle = col(fill); g.fill(d instanceof Path2D ? d : new Path2D(d)); g.globalAlpha = 1; return K; },
    l(d, stroke, w = 1, a = 1) { g.globalAlpha = a; g.strokeStyle = col(stroke); g.lineWidth = w; g.stroke(d instanceof Path2D ? d : new Path2D(d)); g.globalAlpha = 1; return K; },
    r(x, y, w, h, fill, rad = 0, a = 1) { g.globalAlpha = a; g.fillStyle = fill; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, rad) : g.rect(x, y, w, h); g.fill(); g.globalAlpha = 1; return K; },
    e(x, y, rx, ry, fill, a = 1, rot = 0) { g.globalAlpha = a; g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); g.globalAlpha = 1; return K; },
    /** weiche Fläche: nur der Schatten der Form, blur in Einheiten */
    soft(d, color, blur, dx = 0, dy = 0, a = 1) { g.save(); g.globalAlpha = a; g.shadowColor = color; g.shadowBlur = blur * s * g.getTransform().a / s; const off = 9000; g.shadowOffsetX = off + dx * s; g.shadowOffsetY = dy * s; const m = g.getTransform(); g.setTransform(m.a, m.b, m.c, m.d, m.e - off, m.f); g.fillStyle = '#000'; g.fill(d instanceof Path2D ? d : new Path2D(d)); g.restore(); return K; },
    softL(d, color, w, blur, a = 1) { g.save(); g.globalAlpha = a; g.shadowColor = color; g.shadowBlur = blur * g.getTransform().a; const off = 9000; g.shadowOffsetX = off; const m = g.getTransform(); g.setTransform(m.a, m.b, m.c, m.d, m.e - off, m.f); g.strokeStyle = '#000'; g.lineWidth = w; g.stroke(d instanceof Path2D ? d : new Path2D(d)); g.restore(); return K; },
    clip(d, fn) { g.save(); g.clip(d instanceof Path2D ? d : new Path2D(d)); fn(K); g.restore(); return K; },
    at(x, y, sc, rot, fn) { g.save(); g.translate(x, y); g.rotate(rot); Array.isArray(sc) ? g.scale(sc[0], sc[1]) : g.scale(sc, sc); fn(K); g.restore(); return K; },
    mode(m, fn) { g.save(); g.globalCompositeOperation = m; fn(K); g.restore(); return K; },
  };
  fn(K);
  return { canvas: c, rect: [x0, -y1, x1, -y0] };
}
/** Glatter Pfad durch Punkte [[x,y],…] */
export function curve(p, closed = false) {
  const n = p.length, at = (i) => closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]; let d = `M${p[0][0].toFixed(2)} ${p[0][1].toFixed(2)}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(2)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(2)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(2)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(2)} ${c[0].toFixed(2)} ${c[1].toFixed(2)}`; }
  return d + (closed ? 'Z' : '');
}
/** Punkte gleichmäßig auf einer Catmull-Rom-Kurve */
export function sample(p, step) {
  const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], e = p[Math.min(i + 2, p.length - 1)]; const m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < m; k++) { const t = k / m, q = [0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t * t * t)); o.push(q); } }
  o.push(p[p.length - 1]); return o;
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t, al = 1) => { a = hex(a); b = hex(b); t = clamp(t); return `rgba(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()},${al})`; };
/** monotone Kurve durch Stützwerte [[t,v],…]: weiches Anfahren und Auslaufen */
export function track(...k) {
  const n = k.length, h = [], m = [], d = []; for (let i = 0; i < n - 1; i++) { h.push(k[i + 1][0] - k[i][0]); d.push((k[i + 1][1] - k[i][1]) / h[i]); }
  m[0] = 0; m[n - 1] = 0; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const u = (t - k[i][0]) / h[i], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * k[i + 1][1] + (u3 - u2) * h[i] * m[i + 1]; };
}
