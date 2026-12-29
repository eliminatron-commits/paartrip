// Startet den Worker lokal auf einem festen Port: node e2e/api-server.ts <Port> <Adresse der App> [next]
// `next` startet den Worker mit dem Testkapitel (generated-next/, npm run content:next); ohne läuft der echte.
// Fester Port, weil die Adresse des Workers beim Bauen in die App geschrieben wird; das Test-Geschirr
// von Wrangler wählt seinen Port selbst, also leitet dieser kleine Server dorthin weiter.
// Genutzt von den Zwei-Geräte-Tests (Playwright) und von `npm run dev:api`.
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { ActionBody } from '../shared/actions.ts';
import { stepsToFinish, TEST_JPEG } from '../shared/autoplay.ts';
import type { RulesContent } from '../shared/content-schema.ts';
import type { HouseState, Slot } from '../shared/model.ts';
import { activeTurn, advance, applyAction, chapterComplete, chapterOf, moveSpotsFor, placeSpotsFor, type RuleContext, unplacedDeco, upcomingTask } from '../shared/rules.ts';
import { chunks } from '../shared/share.ts';
import { type StoredHouseState, upgradeState } from '../shared/stored-state.ts';
import { dayKey, nextDay as dayAfter } from '../shared/time.ts';
import { NEXT_CONFIG, startLocalApi } from '../worker/test/local-api.ts';

const port = Number(process.argv[2] ?? 8788);
const origin = process.argv[3] ?? 'http://localhost:4173';
const withTestChapter = process.argv[4] === 'next';
const rulesFile = withTestChapter ? 'generated-next/content-rules.json' : 'generated/content-rules.json';

const api = await startLocalApi({ origin, ...(withTestChapter ? { config: NEXT_CONFIG } : {}) });
const upstream = new URL(api.url);

// ---------------------------------------------------------------- Hilfsrouten
// Nur in diesem lokalen Server, nicht im Worker: stellen Zustände her, die im Spiel Tage brauchen würden.
// Alle: POST /__test/<name>?code=<Kopplungscode>

interface Row {
  id: string;
  state: HouseState;
}

async function load(code: string): Promise<Row | null> {
  const row = await (await api.db()).prepare('SELECT id, state FROM houses WHERE code = ?').bind(code).first<{ id: string; state: string }>();
  return row ? { id: row.id, state: upgradeState(JSON.parse(row.state) as StoredHouseState) } : null;
}

/** Ein Foto, das eine über die Regeln angewendete Abgabe mitbrachte; der Stand trägt nur den Verweis. */
interface Photo {
  id: string;
  jpeg: string;
}

/** Schreibt den Stand und – wie der Worker beim Abgleich – die Bilder der angewendeten Abgaben in Stücken in photos. */
async function save(row: Row, state: HouseState, photos: Photo[] = []): Promise<void> {
  const db = await api.db();
  await db.prepare('UPDATE houses SET state = ?, rev = ? WHERE id = ?').bind(JSON.stringify(state), crypto.randomUUID(), row.id).run();
  for (const photo of photos) {
    for (const [part, data] of chunks(photo.jpeg).entries()) {
      await db
        .prepare('INSERT OR IGNORE INTO photos (house_id, id, part, data, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(row.id, photo.id, part, data, new Date().toISOString())
        .run();
    }
  }
}

/** Die Regeln mit den Inhalten dieses Servers; `now` stellt die Zeit (sonst gilt die echte). */
const rules = (now = new Date().toISOString()): RuleContext => ({ content: JSON.parse(readFileSync(rulesFile, 'utf8')) as RulesContent, now });

/** Lässt den Server ein Haus samt Geräten vergessen, so als wäre die Datenbank zurückgesetzt worden. */
async function forgetHouse(code: string): Promise<boolean> {
  const db = await api.db();
  const house = await load(code);
  if (!house) return false;
  for (const table of ['push_subscriptions', 'applied_actions', 'relink_codes', 'photos', 'devices']) {
    await db.prepare(`DELETE FROM ${table} WHERE house_id = ?`).bind(house.id).run();
  }
  await db.prepare('DELETE FROM houses WHERE id = ?').bind(house.id).run();
  return true;
}

/** Besetzt jeden freien Platz des Hauses, so als wäre es vollständig eingerichtet. */
async function fillHouse(code: string): Promise<boolean> {
  const row = await load(code);
  if (!row) return false;
  const state = row.state;
  const chapter = chapterOf(state, rules().content);
  const taken = new Set(state.placements.map((p) => p.spotId));
  // Echte Stücke aus dem Angebot, damit das Haus auf den Bildern eingerichtet aussieht; Dekostücke bleiben draußen
  // (eines kann gerade auf seinen Platz warten). Passt keines mehr, steht dort ein Platzhalter.
  const spare = chapter.pieces.filter((piece) => piece.milestone === undefined && !state.placements.some((p) => p.pieceId === piece.id));
  for (const spot of chapter.rooms.flatMap((room) => room.spots)) {
    if (taken.has(spot.id)) continue;
    const index = spare.findIndex((piece) => piece.fits.includes(spot.kind));
    const [piece] = index >= 0 ? spare.splice(index, 1) : [];
    state.placements.push({ pieceId: piece?.id ?? `filler-${spot.id}`, spotId: spot.id });
  }
  await save(row, state);
  return true;
}

/** Als wäre ein Tag vergangen: Ist die laufende Aufgabe erledigt, erscheint die nächste. */
function nextDay(state: HouseState, ctx: RuleContext): HouseState {
  if (!state.task?.completedAt) return state;
  // Die erledigte Aufgabe gilt als längst erschienen – dann lässt die Tagesregel die nächste zu.
  const moved = advance({ ...state, task: { ...state.task, availableOn: '2000-01-01' } }, ctx);
  // Gibt es keine weitere Aufgabe, bleibt alles, wie es war.
  return moved.task?.taskId === state.task.taskId ? state : moved;
}

/** Beide erledigen die laufende Aufgabe, über die echten Regeln. Liefert null, wenn keine offen ist. Mitgebrachte Fotos landen in `photos`. */
function finish(state: HouseState, ctx: RuleContext, photos: Photo[]): HouseState | null {
  const steps = stepsToFinish(state.task, chapterOf(state, ctx.content));
  if (steps.length === 0) return null;
  for (const step of steps) {
    const applied = applyAction(state, step.slot, { ...step.action, id: crypto.randomUUID(), at: ctx.now }, ctx);
    if (applied.result.outcome !== 'applied') throw new Error(`Schritt abgelehnt: ${JSON.stringify(step.action)}`);
    if (step.action.type === 'share.submit' && step.action.photo) photos.push({ id: step.action.photo.id, jpeg: step.action.photo.jpeg });
    state = applied.state;
  }
  return state;
}

/**
 * Lässt, falls die laufende Aufgabe erledigt ist, die nächste erscheinen. Wie bei `finishTask` geschieht es mit `now` (ISO-Zeit)
 * am Tag der gestellten Uhr des Tests – sonst liegt es für dessen Geräte Tage zurück, und die übernächste rückt gleich nach.
 */
async function nextTask(code: string, params: URLSearchParams): Promise<boolean> {
  const row = await load(code);
  if (!row) return false;
  await save(row, nextDay(row.state, rules(params.get('now') ?? undefined)));
  return true;
}

/** Erledigt die laufende Aufgabe so, wie zwei Spieler es täten (eine schon erledigte gilt als von gestern). */
async function finishTask(code: string, params: URLSearchParams): Promise<boolean> {
  const row = await load(code);
  if (!row) return false;
  const ctx = rules(params.get('now') ?? undefined);
  const photos: Photo[] = [];
  const finished = finish(nextDay(row.state, ctx), ctx, photos);
  if (!finished) return false;
  await save(row, finished, photos);
  return true;
}

/**
 * Spielt so weit, bis die Aufgabe `task` die laufende, offene ist. Die Meilensteine auf dem Weg dorthin gelten
 * als von beiden gesehen – wer zu einer späten Aufgabe will, müsste sonst auf jedem Gerät erst durch jede Szene.
 */
async function openTask(code: string, params: URLSearchParams): Promise<boolean> {
  const row = await load(code);
  const wanted = params.get('task');
  if (!row || !wanted) return false;
  const ctx = rules();
  const photos: Photo[] = [];
  let state = nextDay(row.state, ctx);
  while (state.task?.taskId !== wanted) {
    const finished = finish(state, ctx, photos);
    if (!finished) return false;
    state = nextDay(finished, ctx);
    if (state === finished) return false;
  }
  if (state.task.completedAt !== null) return false;
  await save(row, seeAllMilestones(state, ctx), photos);
  return true;
}

/** Meilenstein-Szenen, die ein Spieler noch nicht gesehen hat, gelten für beide als gesehen. */
function seeAllMilestones(state: HouseState, ctx: RuleContext): HouseState {
  for (const milestone of state.milestones) {
    for (const slot of ['a', 'b'] as const) {
      if (milestone.seenBy.includes(slot)) continue;
      state = applyAction(state, slot, { type: 'milestone.seen', milestone: milestone.at, id: crypto.randomUUID(), at: ctx.now }, ctx).state;
    }
  }
  return state;
}

/** Wendet eine Aktion über die echten Regeln an und bricht ab, wenn sie abgelehnt wird. */
function applyOrThrow(state: HouseState, slot: Slot, action: ActionBody, ctx: RuleContext): HouseState {
  const applied = applyAction(state, slot, { ...action, id: crypto.randomUUID(), at: ctx.now }, ctx);
  if (applied.result.outcome !== 'applied') throw new Error(`Aktion abgelehnt (${applied.result.reason}): ${JSON.stringify(action)}`);
  return applied.state;
}

/**
 * Spielt das laufende Kapitel zu Ende, über die echten Regeln: jede restliche Aufgabe (ohne Tage zu warten),
 * jeder Bauzug, jedes Dekostück, jede Szene für beide. Der Kapitelwechsel selbst bleibt der Uhr überlassen –
 * er kommt am Tag nach der letzten Aufgabe, beim nächsten Abgleich.
 */
function finishChapter(state: HouseState, ctx: RuleContext, photos: Photo[]): HouseState {
  const chapter = chapterOf(state, ctx.content);
  const piece = (id: string) => {
    const found = chapter.pieces.find((p) => p.id === id);
    if (!found) throw new Error(`Stück ${id} fehlt in den Inhalten`);
    return found;
  };
  // Jede Runde bringt einen Schritt weiter; die Grenze schützt nur vor einer Endlosschleife bei Regelfehlern.
  for (let round = 0; !chapterComplete(state, chapter); round++) {
    if (round > 1000) throw new Error('Kapitel lässt sich nicht beenden');
    const turn = activeTurn(state);
    const deco = unplacedDeco(state)[0];
    if (turn) {
      // Der Wählende nimmt das erste Stück des Angebots, das noch Platz hat; der andere stellt es auf.
      const pieceId = turn.chosen ?? turn.offer.find((id) => placeSpotsFor(piece(id), state, chapter).length > 0);
      if (!pieceId) throw new Error(`Bauzug ${turn.n}: nichts im Angebot hat Platz`);
      if (turn.chosen === null) state = applyOrThrow(state, turn.chooser, { type: 'build.choose', turn: turn.n, pieceId }, ctx);
      const spot = placeSpotsFor(piece(pieceId), state, chapter)[0];
      if (!spot) throw new Error(`Bauzug ${turn.n}: kein Platz für ${pieceId}`);
      state = applyOrThrow(state, turn.chooser === 'a' ? 'b' : 'a', { type: 'build.place', turn: turn.n, spotId: spot.id }, ctx);
    } else if (deco) {
      const spot = moveSpotsFor(piece(deco), state, chapter)[0];
      if (!spot) throw new Error(`Dekostück ${deco}: kein Platz`);
      state = applyOrThrow(state, 'a', { type: 'piece.move', pieceId: deco, spotId: spot.id }, ctx);
    } else if (state.milestones.some((m) => !m.seenBy.includes('a') || !m.seenBy.includes('b'))) {
      state = seeAllMilestones(state, ctx);
    } else {
      // Aufgabe: die laufende erledigen; ist sie schon erledigt, lässt die Tagesregel (als wäre ein Tag vergangen) die nächste erscheinen.
      const finished = finish(state, ctx, photos);
      if (finished) state = finished;
      else {
        const moved = nextDay(state, ctx);
        if (moved === state) throw new Error(`Kapitel steckt fest (nächste Aufgabe: ${upcomingTask(state, chapter)?.id ?? 'keine'})`);
        state = moved;
      }
    }
  }
  return state;
}

/**
 * Beendet das laufende Kapitel (siehe `finishChapter`). Gibt es nichts mehr zu tun, ändert sich nichts.
 * Mit `now` (ISO-Zeit) gelten die Aufgaben als zu dieser Zeit erledigt – so liegt das Ende eines Kapitels am Tag der
 * gestellten Uhr des Tests, nicht an dem der echten. Mit `count` spielt er so viele Kapitel nacheinander, jedes einen Tag nach
 * dem vorigen; das nächste beginnt über dieselbe Regel wie beim Abgleich (`advance`).
 */
async function finishChapterRoute(code: string, params: URLSearchParams): Promise<boolean> {
  const row = await load(code);
  if (!row) return false;
  const photos: Photo[] = [];
  const first = params.get('now') ?? new Date().toISOString();
  let state = finishChapter(row.state, rules(first), photos);
  let day = dayKey(first);
  for (let i = 1; i < Number(params.get('count') ?? 1); i++) {
    day = dayAfter(day);
    const ctx = rules(`${day}T12:00:00Z`);
    state = finishChapter(advance(state, ctx), ctx, photos);
  }
  await save(row, state, photos);
  return true;
}

/**
 * Ersetzt den Stand dieses Hauses durch das ausgedachte Paar aus shared/fixtures/house-before-chapter3.json (Mira und Tom,
 * Kapitel 1 und 2 gespielt): `which=running` am Tag von Aufgabe 58 der Reise, `which=ended` nach deren letzter Aufgabe –
 * liegt die Uhr danach, beginnt beim nächsten Abgleich das dritte Kapitel. Die Geräte bleiben gekoppelt.
 */
async function loadHouse(code: string, params: URLSearchParams): Promise<boolean> {
  const row = await load(code);
  const fixture = JSON.parse(readFileSync('shared/fixtures/house-before-chapter3.json', 'utf8')) as Record<string, { state: HouseState }>;
  const saved = fixture[params.get('which') ?? 'ended'];
  if (!row || !saved) return false;
  const photos = [...saved.state.past.flatMap((p) => p.done), ...saved.state.done].flatMap((done) =>
    done.progress.type === 'share' ? Object.values(done.progress.entries).flatMap((entry) => (entry?.photo ? [{ id: entry.photo.id, jpeg: TEST_JPEG }] : [])) : [],
  );
  await save(row, { ...saved.state, id: row.id }, photos);
  return true;
}

const TEST_ROUTES: Record<string, (code: string, params: URLSearchParams) => Promise<boolean>> = {
  '/__test/forget-house': forgetHouse,
  '/__test/fill-house': fillHouse,
  '/__test/next-task': nextTask,
  '/__test/finish-task': finishTask,
  '/__test/open-task': openTask,
  '/__test/finish-chapter': finishChapterRoute,
  '/__test/load-house': loadHouse,
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  const helper = req.method === 'POST' ? TEST_ROUTES[url.pathname] : undefined;
  if (helper) {
    helper(url.searchParams.get('code') ?? '', url.searchParams).then(
      (found) => res.writeHead(found ? 204 : 404).end(),
      (error: unknown) => {
        console.error(error);
        res.writeHead(500).end();
      },
    );
    return;
  }
  const forward = request(
    { host: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: { ...req.headers, host: upstream.host } },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  forward.on('error', () => res.writeHead(502).end());
  req.pipe(forward);
});
// Node schließt eine ungenutzte Verbindung nach sechs Sekunden. Ruft ein Test die nächste Hilfsroute genau dann auf, reißt
// sie ab (ECONNRESET, im Nachbau des Workflows nach 5999 ms gesehen). Länger als jede Pause zwischen zwei Aufrufen:
server.keepAliveTimeout = 10 * 60_000;
server.listen(port, () => {
  console.log(`Lokaler Worker${withTestChapter ? ' mit Testkapitel' : ''} auf http://localhost:${port} (nimmt Anfragen von ${origin} an)`);
});
