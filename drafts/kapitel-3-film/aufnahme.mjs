// Aufnahmegerät für die Filmproben in drafts/ (nur Werkzeug, kein Bau- oder Testschritt liest es). Bilder nach screenshots/film/.
// Braucht Edge und für Blätter und Videos ffmpeg. Aufruf im Repo, z. B.: node drafts/kapitel-3-film/aufnahme.mjs kapitel-3-film sheet
//   node aufnahme.mjs <name> stills 0.5,3,7.2 [--w 440 --h 956 --dpr 2 --browser msedge|webkit --out ordner]
//   node aufnahme.mjs <name> strip <von> <bis> [--n 12]        dichte Bildfolge eines Abschnitts als ein Blatt
//   node aufnahme.mjs <name> sheet [--n 16]                     Überblick über den ganzen Film als ein Blatt
//   node aufnahme.mjs <name> video [--fps 30 --dpr 1.5]         mp4
//   node aufnahme.mjs <name> spruenge [--w 440 --h 956]          sucht Stellen, an denen etwas von einem Bild aufs andere springt
//   node aufnahme.mjs <name> perf                               GPU-Zeit je Einstellung in ms
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
const { webkit, chromium } = require('@playwright/test');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [name, mode, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; };
const pos = rest.filter((a, i) => !a.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));
const W = +opt('w', 440), H = +opt('h', 956), DPR = +opt('dpr', mode === 'video' ? 1.5 : 2);
const out = path.resolve(root, opt('out', path.join('screenshots', 'film', name)));
fs.mkdirSync(out, { recursive: true });
// Vite nur als Server: So laufen auch die TypeScript-Dateien aus src/film/ ohne Bau.
const server = await createServer({ root, configFile: false, appType: 'mpa', logLevel: 'error', cacheDir: path.join(out, '.vite'), optimizeDeps: { noDiscovery: true }, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/drafts/${name}/index.html?capture`;
const which = opt('browser', 'msedge');
const browser = which === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
async function open() {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, reducedMotion: opt('calm') ? 'reduce' : 'no-preference' });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[konsole]', m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log('[fehler]', String(e).slice(0, 600)));
  await page.goto(url);
  await page.waitForFunction(() => window.film, null, { timeout: 30000 });
  await page.evaluate(() => window.film.ready);
  return page;
}
async function frame(page, t, file, type = 'png') {
  await page.evaluate(async (t) => { await window.film.renderAt(t); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
  return page.screenshot({ path: file, type, ...(type === 'jpeg' ? { quality: 95 } : {}) });
}
/** Verteilt n Bilder auf mehrere Seiten, die gleichzeitig arbeiten; jedes Bild hängt nur von seiner Zeit ab. */
async function spread(n, pages, job) {
  const open_ = await Promise.all(Array.from({ length: pages }, open)); let next = 0;
  await Promise.all(open_.map(async (p) => { while (next < n) { const i = next++; await job(p, i); } }));
  await Promise.all(open_.map((p) => p.close()));
}
const ff = (args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' }); if (r.status) console.log(r.stderr); };
async function sheet(times, file) {
  const tmp = fs.mkdtempSync(path.join(out, 'tmp-'));
  await spread(times.length, Math.min(4, times.length), (p, i) => frame(p, times[i], path.join(tmp, String(i).padStart(3, '0') + '.png')));
  const cols = Math.min(times.length, times.length > 8 ? Math.ceil(times.length / 2) : times.length);
  ff(['-framerate', '1', '-i', path.join(tmp, '%03d.png'), '-vf', `scale=300:-1,tile=${cols}x${Math.ceil(times.length / cols)}:padding=6:color=white`, '-frames:v', '1', file]);
  fs.rmSync(tmp, { recursive: true }); console.log(file, '| Zeiten:', times.map((t) => t.toFixed(2)).join(' '));
}
try {
  if (mode === 'stills') {
    const ts = pos[0].split(',').map(Number);
    await spread(ts.length, Math.min(4, ts.length), async (page, i) => { const t = ts[i]; const f = path.join(out, `t${t.toFixed(2)}-${W}x${H}-${which}.png`); await frame(page, t, f); console.log(f); });
  } else if (mode === 'strip') {
    const [a, b] = pos.map(Number), n = +opt('n', 12);
    await sheet(Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1)), path.join(out, `strip-${a}-${b}.png`));
  } else if (mode === 'sheet') {
    const page = await open(); const d = await page.evaluate(() => window.film.duration); await page.close(); const n = +opt('n', 16);
    await sheet(Array.from({ length: n }, (_, i) => (d * (i + 0.5)) / n), path.join(out, 'sheet.png'));
  } else if (mode === 'video') {
    const fps = +opt('fps', 30), probe = await open();
    const d = await probe.evaluate(() => window.film.duration), total = Math.round(d * fps), tmp = fs.mkdtempSync(path.join(out, 'vid-'));
    await probe.close(); await spread(total, +opt('pages', 8), (p, i) => frame(p, i / fps, path.join(tmp, String(i).padStart(5, '0') + '.jpg'), 'jpeg'));
    const file = path.join(out, `${name}.mp4`);
    ff(['-framerate', String(fps), '-i', path.join(tmp, '%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
    fs.rmSync(tmp, { recursive: true }); console.log(file, total, 'Bilder');
  } else if (mode === 'spruenge') {
    // 240 Bilder je Filmsekunde; was dabei auffällt, wird eingegrenzt: Bewegung verschwindet dann, ein Sprung bleibt ein Sprung.
    const probe = await open(), d = await probe.evaluate(() => window.film.duration); await probe.close();
    const pages = +opt('pages', 6), rate = 240, total = Math.floor(d * rate);
    const found = await Promise.all(Array.from({ length: pages }, async (_, k) => {
      const page = await open(), a = Math.floor((total * k) / pages), b = Math.floor((total * (k + 1)) / pages);
      const hits = await page.evaluate(async ([a, b, rate]) => {
        const { picture, gl } = window.film; picture.resize(innerWidth, innerHeight, 0.4);
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, cell = 16, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell); let now = new Uint8Array(w * h * 4), old = new Uint8Array(w * h * 4); const hits = [];
        const shot = (t, into) => { picture.renderAt(t); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, into); };
        const worst = (p, q) => { const sum = new Uint32Array(cols * rows); for (let i = 0, n = 0; n < w * h; n++, i += 4) sum[((n / w / cell) | 0) * cols + (((n % w) / cell) | 0)] += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); let m = 0, at = 0, many = 0; sum.forEach((v, c) => { const x = v / (cell * cell * 3); if (x > 1) many++; if (x > m) { m = x; at = c; } }); return { m, many, x: ((at % cols) + 0.5) / cols, y: 1 - (((at / cols) | 0) + 0.5) / rows }; };
        shot(a / rate, old);
        for (let n = a + 1; n <= b; n++) { shot(n / rate, now); if (worst(old, now).m > 4) { // eingrenzen: Bleibt der Unterschied, wenn die Zeitspanne schrumpft? Unter 3 sind es nur harte Kanten.
          let lo = (n - 1) / rate, hi = n / rate; const p = new Uint8Array(w * h * 4), q = new Uint8Array(w * h * 4), mid = new Uint8Array(w * h * 4); shot(lo, p); shot(hi, q);
          for (let i = 0; i < 7; i++) { const c = (lo + hi) / 2; shot(c, mid); if (worst(p, mid).m > worst(mid, q).m) { hi = c; q.set(mid); } else { lo = c; p.set(mid); } }
          const r = worst(p, q); if (r.m > 3) hits.push({ t: +hi.toFixed(4), staerke: +r.m.toFixed(1), felder: r.many, x: +r.x.toFixed(2), y: +r.y.toFixed(2) }); }
          [old, now] = [now, old]; if (n % 50 === 0) await new Promise((r) => setTimeout(r)); }
        return hits; }, [a, b, rate]);
      await page.close(); return hits; }));
    console.log(total, 'Bilder,', found.flat().length, 'Sprünge'); for (const hit of found.flat()) console.log(JSON.stringify(hit));
  } else if (mode === 'perf') {
    const page = await open();
    const r = await page.evaluate(async () => {
      const f = window.film, gl = f.gl; const out = [];
      for (const s of f.shots) {
        const ts = Array.from({ length: 30 }, (_, i) => s.start + ((s.end - s.start) * (i + 0.5)) / 30); const px = new Uint8Array(4);
        const run = async () => { const a = performance.now(); for (const t of ts) { await f.renderAt(t); gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - a) / ts.length; };
        await run(); const v = [await run(), await run(), await run()].sort((a, b) => a - b); out.push({ shot: s.id, ms: +v[1].toFixed(2) });
      }
      return { canvas: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null, out };
    });
    console.log(JSON.stringify(r));
  }
} finally { await browser.close(); await server.close(); }
