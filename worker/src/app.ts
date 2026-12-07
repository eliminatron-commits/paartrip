// Der eine Worker: Koppeln, Abgleich und Push. Er hält je Haus den Stand in D1 (Quelle der Wahrheit),
// wendet Aktionen über die Regeln aus shared/ an und gibt jedem Gerät nur die für es gefilterte Sicht.
// Die Inhalte kommen von außen (createWorker): index.ts gibt die echten aus content/ hinein, die Tests des
// Kapitelwechsels ein Bündel mit Testkapitel (worker/test/next/) – das nie veröffentlicht wird.
import type { ActionResult } from '../../shared/actions.ts';
import { type ApiError, type ApiErrorCode, type EnterHouseResponse, type OkResponse, type PhotoResponse, type PushKeyResponse, type RelinkResponse, ROUTES, type SyncResponse } from '../../shared/api.ts';
import type { RulesContent } from '../../shared/content-schema.ts';
import { type HouseState, otherSlot } from '../../shared/model.ts';
import { advance, announceTask, applyAction, createHouse, joinHouse, type PushEffect, type RuleContext } from '../../shared/rules.ts';
import { deriveView, type ViewContext } from '../../shared/view.ts';
import { CODE_LENGTH, LIMITS, normalizeCode, RELINK_HOURS } from '../../shared/limits.ts';
import { visiblePhotoIds } from '../../shared/share.ts';
import { createHouseSchema, joinHouseSchema, pushSubscribeSchema, syncSchema } from '../../shared/wire.ts';
import { deliver, pushKeys, sendTest } from './push.ts';
import {
  addSecondDevice,
  allHouseIds,
  claimRelink,
  countHouses,
  deleteSubscription,
  type Device,
  findDevice,
  findHouseByCode,
  findRelink,
  hashToken,
  insertHouse,
  knownActionIds,
  loadHouse,
  loadPhoto,
  newCode,
  newToken,
  type PhotoUpload,
  putRelinkCode,
  putSubscription,
  saveHouse,
  type SeenAction,
  subscriptionOf,
} from './store.ts';

export interface Env {
  DB: D1Database;
  /** Einzige Herkunft, deren Anfragen der Worker annimmt: die Pages-Adresse der App. */
  ALLOWED_ORIGIN: string;
  /** Obergrenze an Häusern. Die App ist für ein Paar gedacht; die Grenze schützt den Gratis-Tarif. */
  MAX_HOUSES: string;
  VAPID_PUBLIC_KEY: string;
  /** Secret, nie im Repo. */
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT: string;
  /** Erlaubte Push-Dienste (Endungen der Hostnamen, durch Komma getrennt). */
  PUSH_HOSTS: string;
  /** Wartezeit vor der Probe-Mitteilung, damit man die App vorher schließen kann. */
  PUSH_TEST_DELAY_MS: string;
  /**
   * "1": Die Serverzeit lässt sich je Anfrage über den Kopf X-Test-Now stellen – nur lokal und in den Tests,
   * damit sich der Tageswechsel prüfen lässt. Im Betrieb fehlt die Variable, der Kopf wird dann überlesen.
   */
  TEST_CLOCK?: string;
}

/** Wie oft ein Schreibversuch wiederholt wird, wenn das andere Gerät gleichzeitig geschrieben hat. */
const WRITE_ATTEMPTS = 4;

/** Kurze, zufällige Pause vor einem neuen Versuch, damit zwei Geräte nicht im Gleichschritt kollidieren. */
function pauseBeforeRetry(): Promise<void> {
  return new Promise((done) => setTimeout(done, 5 + Math.random() * 25));
}
const MAX_BODY_CHARS = 100_000;
/** Ein Abgleich darf ein Foto tragen (base64) und dazu, was sonst in einen Abgleich passt. */
const MAX_SYNC_BODY_CHARS = LIMITS.photoChars + 100_000;
/** Ein UTF-16-Zeichen belegt in UTF-8 höchstens 3 Bytes. */
const MAX_UTF8_PER_CHAR = 3;

class HttpError extends Error {
  status: number;
  code: ApiErrorCode;
  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

async function readBody<T>(
  request: Request,
  schema: { safeParse(input: unknown): { success: true; data: T } | { success: false } },
  maxChars = MAX_BODY_CHARS,
): Promise<T> {
  // Steht die Länge im Kopf und ist sie schon in Bytes zu groß, wird der Körper gar nicht erst gelesen.
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > maxChars * MAX_UTF8_PER_CHAR) throw new HttpError(413, 'bad_request', 'Request too large.');
  const text = await request.text();
  if (text.length > maxChars) throw new HttpError(413, 'bad_request', 'Request too large.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'bad_request', 'Request is not valid JSON.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, 'bad_request', 'Request does not match the expected shape.');
  return parsed.data;
}

async function requireDevice(request: Request, env: Env): Promise<Device> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  const device = token ? await findDevice(env.DB, token) : null;
  if (!device) throw new HttpError(401, 'unauthorized', 'This device is not linked to a house.');
  return device;
}

/** Die Sicht entsteht aus denselben Inhalten und derselben Serverzeit wie die Regeln. */
function viewContext(rules: RuleContext, pairingCode: string): ViewContext {
  return { content: rules.content, now: rules.now, pairingCode };
}

/** Serverzeit. Nur mit TEST_CLOCK (lokal, Tests) gilt stattdessen die Zeit aus dem Kopf X-Test-Now. */
function serverNow(request: Request, env: Env): string {
  const set = env.TEST_CLOCK === '1' ? request.headers.get('X-Test-Now') : null;
  const time = set ? new Date(set) : new Date();
  return (Number.isNaN(time.getTime()) ? new Date() : time).toISOString();
}

// ---------------------------------------------------------------- Koppeln

async function handleCreateHouse(request: Request, env: Env, rules: RuleContext): Promise<EnterHouseResponse> {
  const { name } = await readBody(request, createHouseSchema);
  if ((await countHouses(env.DB)) >= Number(env.MAX_HOUSES)) {
    throw new HttpError(403, 'house_limit', 'No more houses can be created on this server.');
  }
  const state = createHouse(crypto.randomUUID(), name, rules);
  const token = newToken();
  const tokenHash = await hashToken(token);
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const code = newCode();
    if (await insertHouse(env.DB, state, code, tokenHash, rules.now)) {
      return { token, view: deriveView(state, 'a', viewContext(rules, code)) };
    }
  }
  throw new HttpError(503, 'busy', 'Please try again.');
}

async function handleJoinHouse(request: Request, env: Env, rules: RuleContext): Promise<EnterHouseResponse> {
  const body = await readBody(request, joinHouseSchema);
  const code = normalizeCode(body.code);
  if (code.length !== CODE_LENGTH) throw new HttpError(404, 'invalid_code', 'No house with this code.');
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const house = await findHouseByCode(env.DB, code);
    // Kein Kopplungscode: vielleicht ein Code zum Neu-Verbinden.
    if (!house) return await claimRelinkCode(env, code, rules);
    const next = joinHouse(house.state, body.name, rules);
    // Das Haus ist nach dem zweiten Spieler geschlossen – jeder weitere Beitritt endet hier.
    if (!next) throw new HttpError(409, 'house_full', 'This house already has two people.');
    const token = newToken();
    if (await addSecondDevice(env.DB, house, next, await hashToken(token), rules.now)) {
      return { token, view: deriveView(next, 'b', viewContext(rules, house.code)) };
    }
    await pauseBeforeRetry();
  }
  throw new HttpError(503, 'busy', 'Please try again.');
}

// ---------------------------------------------------------------- Neu verbinden

/**
 * Wer die App noch hat, stellt einen Code für den Platz des Partners aus (der hat seine App verloren und
 * keine Sicherung). Am Stand des Hauses ändert sich nichts – nur welches Gerät den Platz vertritt.
 */
async function handleRelink(request: Request, env: Env, rules: RuleContext): Promise<RelinkResponse> {
  const device = await requireDevice(request, env);
  const house = await loadHouse(env.DB, device.houseId);
  if (!house) throw new HttpError(404, 'not_found', 'This house no longer exists.');
  if (!house.state.players.b) throw new HttpError(409, 'no_partner', 'Your partner has not moved in yet.');
  const target = { houseId: house.id, slot: otherSlot(device.slot) };
  const expiresAt = new Date(Date.parse(rules.now) + RELINK_HOURS * 3_600_000).toISOString();
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const code = newCode();
    if (await putRelinkCode(env.DB, target, code, expiresAt, rules.now)) return { code, expiresAt };
  }
  throw new HttpError(503, 'busy', 'Please try again.');
}

/** Einlösen über "I have a code". Der eingegebene Name bleibt unbeachtet: Der Platz behält seinen Namen. */
async function claimRelinkCode(env: Env, code: string, rules: RuleContext): Promise<EnterHouseResponse> {
  const target = await findRelink(env.DB, code, rules.now);
  if (!target) throw new HttpError(404, 'invalid_code', 'No house with this code.');
  const token = newToken();
  if (!(await claimRelink(env.DB, target, code, await hashToken(token), rules.now))) {
    throw new HttpError(404, 'invalid_code', 'No house with this code.');
  }
  const house = await loadHouse(env.DB, target.houseId);
  if (!house) throw new HttpError(404, 'not_found', 'This house no longer exists.');
  return { token, view: deriveView(house.state, target.slot, viewContext(rules, house.code)) };
}

// ---------------------------------------------------------------- Abgleich

async function handleSync(request: Request, env: Env, ctx: ExecutionContext, rules: RuleContext): Promise<SyncResponse> {
  const device = await requireDevice(request, env);
  const { actions } = await readBody(request, syncSchema, MAX_SYNC_BODY_CHARS);

  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const house = await loadHouse(env.DB, device.houseId);
    if (!house) throw new HttpError(404, 'not_found', 'This house no longer exists.');
    const known = await knownActionIds(
      env.DB,
      house.id,
      actions.map((a) => a.id),
    );

    // Hat seit dem letzten Abgleich ein neuer Tag begonnen, erscheint jetzt die nächste Aufgabe.
    let state: HouseState = advance(house.state, rules);
    const results: ActionResult[] = [];
    const seen: SeenAction[] = [];
    const effects: PushEffect[] = [];
    // Die Bilder der angewendeten Abgaben; sie kommen mit dem Stand in die Datenbank, nie in den Stand selbst.
    const photos: PhotoUpload[] = [];
    for (const action of actions) {
      // Jede id wird höchstens einmal angewendet – auch wenn sie nach einem Abbruch erneut ankommt.
      if (known.has(action.id)) {
        results.push({ id: action.id, outcome: 'duplicate' });
        continue;
      }
      known.add(action.id);
      const applied = applyAction(state, device.slot, action, rules);
      state = applied.state;
      results.push(applied.result);
      seen.push({ id: action.id, outcome: applied.result.outcome });
      effects.push(...applied.effects);
      if (applied.result.outcome === 'applied' && action.type === 'share.submit' && action.photo) photos.push({ id: action.photo.id, jpeg: action.photo.jpeg });
    }
    // Hat eine Aktion das Kapitel abgeschlossen (letztes Stück, letzte Szene gesehen) und ist der Tag dafür
    // schon da, beginnt das nächste gleich – wie eine Aufgabe nach einer Pause sofort nachrückt.
    if (seen.length > 0) state = advance(state, rules);

    const unchanged = seen.length === 0 && state === house.state;
    const saved = unchanged || (await saveHouse(env.DB, house, state, device.slot, seen, rules.now, photos));
    if (saved) {
      if (effects.length > 0) ctx.waitUntil(deliver(env, state, effects));
      // Die Sicht ist das Einzige, was das Gerät vom Stand erfährt.
      return { view: deriveView(state, device.slot, viewContext(rules, house.code)), results };
    }
    await pauseBeforeRetry();
  }
  throw new HttpError(503, 'busy', 'Please try again.');
}

// ---------------------------------------------------------------- Fotos

const PHOTO_ID = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Ein Foto abrufen: nur eines, das die eigene Sicht nennt (die Sicht filtert, was verborgen ist). Ein verborgenes
 * Foto, eine ausgedachte id und das Foto eines fremden Hauses bekommen dieselbe Antwort – wer rät, erfährt nichts.
 * Der Worker rechnet nie am Bild; er reicht den Text durch.
 */
async function handlePhoto(request: Request, env: Env, rules: RuleContext, id: string): Promise<PhotoResponse> {
  const device = await requireDevice(request, env);
  const missing = new HttpError(404, 'not_found', 'No such photo.');
  if (!PHOTO_ID.test(id)) throw missing;
  const house = await loadHouse(env.DB, device.houseId);
  if (!house) throw missing;
  const view = deriveView(house.state, device.slot, viewContext(rules, house.code));
  if (!visiblePhotoIds(view).has(id)) throw missing;
  const jpeg = await loadPhoto(env.DB, house.id, id);
  if (jpeg === null) throw missing;
  return { id, jpeg };
}

// ---------------------------------------------------------------- Push

async function handlePushSubscribe(request: Request, env: Env, now: string): Promise<OkResponse> {
  const device = await requireDevice(request, env);
  const body = await readBody(request, pushSubscribeSchema);
  const url = new URL(body.endpoint);
  // Nur bekannte Push-Dienste: Der Worker schickt später Anfragen an diese Adresse.
  const hosts = env.PUSH_HOSTS.split(',').map((h) => h.trim()).filter(Boolean);
  const allowed = hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  const secure = url.protocol === 'https:' || url.hostname === '127.0.0.1';
  if (!allowed || !secure) throw new HttpError(400, 'bad_request', 'Unknown push service.');
  await putSubscription(env.DB, device, { endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth }, now);
  return { ok: true };
}

async function handlePushTest(request: Request, env: Env, ctx: ExecutionContext): Promise<OkResponse> {
  const device = await requireDevice(request, env);
  if (!pushKeys(env)) throw new HttpError(503, 'push_unavailable', 'Notifications are not set up on the server.');
  const subscription = await subscriptionOf(env.DB, device.tokenHash);
  if (!subscription) throw new HttpError(409, 'no_subscription', 'Notifications are not enabled on this device.');
  ctx.waitUntil(sendTest(env, subscription));
  return { ok: true };
}

// ---------------------------------------------------------------- Morgen-Mitteilung

/**
 * Läuft einmal am Morgen (Cron-Trigger in wrangler.jsonc): Wo über Nacht eine neue Aufgabe fällig wurde,
 * erscheint sie jetzt, und wer seinen Teil noch nicht getan hat, bekommt "neue Aufgabe". Das Spiel selbst
 * hängt nicht daran – beim Abgleich erscheint die Aufgabe genauso; hier geht es nur um die Mitteilung.
 */
async function announceNewTasks(env: Env, now: string, content: RulesContent): Promise<void> {
  const rules: RuleContext = { content, now };
  for (const id of await allHouseIds(env.DB)) {
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const house = await loadHouse(env.DB, id);
        if (!house) break;
        const state = advance(house.state, rules);
        // Hat gerade ein Gerät geschrieben: neu laden und noch einmal ansehen.
        if (state !== house.state && !(await saveHouse(env.DB, house, state, 'a', [], now))) continue;
        await deliver(env, state, announceTask(state, rules));
        break;
      }
    } catch (error) {
      // Ein Haus mit einem Fehler darf die anderen nicht um ihre Mitteilung bringen.
      console.error(`Morgen-Mitteilung für Haus ${id} gescheitert`, error);
    }
  }
}

// ---------------------------------------------------------------- Einstieg

async function route(request: Request, env: Env, ctx: ExecutionContext, content: RulesContent): Promise<{ status: number; body: unknown }> {
  const { pathname } = new URL(request.url);
  const rules: RuleContext = { content, now: serverNow(request, env) };
  const key = `${request.method} ${pathname}`;
  if (request.method === ROUTES.photo.method && pathname.startsWith(ROUTES.photo.path)) {
    return { status: 200, body: await handlePhoto(request, env, rules, pathname.slice(ROUTES.photo.path.length)) };
  }
  switch (key) {
    case 'POST /houses':
      return { status: 201, body: await handleCreateHouse(request, env, rules) };
    case 'POST /houses/join':
      return { status: 201, body: await handleJoinHouse(request, env, rules) };
    case 'POST /relink':
      return { status: 201, body: await handleRelink(request, env, rules) };
    case 'POST /sync':
      return { status: 200, body: await handleSync(request, env, ctx, rules) };
    case 'GET /push/key': {
      await requireDevice(request, env);
      if (!pushKeys(env)) throw new HttpError(503, 'push_unavailable', 'Notifications are not set up on the server.');
      return { status: 200, body: { publicKey: env.VAPID_PUBLIC_KEY } satisfies PushKeyResponse };
    }
    case 'PUT /push/subscription':
      return { status: 200, body: await handlePushSubscribe(request, env, rules.now) };
    case 'DELETE /push/subscription': {
      const device = await requireDevice(request, env);
      await deleteSubscription(env.DB, device.tokenHash);
      return { status: 200, body: { ok: true } satisfies OkResponse };
    }
    case 'POST /push/test':
      return { status: 200, body: await handlePushTest(request, env, ctx) };
    default:
      throw new HttpError(404, 'not_found', 'Unknown route.');
  }
}

/** Der Worker mit diesen Inhalten. */
export function createWorker(content: RulesContent): ExportedHandler<Env> {
  return {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      const { pathname } = new URL(request.url);
      // Lebenszeichen ohne Daten – zum Nachsehen im Browser, ob der Worker läuft.
      if (request.method === 'GET' && pathname === '/') return new Response('paartrip-api ok\n', { headers: { 'Content-Type': 'text/plain' } });

      // Nur die App-Adresse darf anfragen. Fremde Herkunft bekommt weder Daten noch CORS-Freigabe.
      if (request.headers.get('Origin') !== env.ALLOWED_ORIGIN) {
        return json({ error: 'forbidden', message: 'Requests are only accepted from the app.' } satisfies ApiError, 403, {});
      }
      // Fotos nie zwischenspeichern: Ob eines sichtbar ist, hängt vom Stand ab und ändert sich mit der Abgabe des anderen.
      const cors = {
        'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
        Vary: 'Origin',
        ...(pathname.startsWith(ROUTES.photo.path) ? { 'Cache-Control': 'no-store' } : {}),
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            ...cors,
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
            'Access-Control-Max-Age': '86400',
          },
        });
      }

      try {
        const { status, body } = await route(request, env, ctx, content);
        return json(body, status, cors);
      } catch (error) {
        if (error instanceof HttpError) return json({ error: error.code, message: error.message } satisfies ApiError, error.status, cors);
        console.error(error);
        return json({ error: 'server_error', message: 'Something went wrong on the server.' } satisfies ApiError, 500, cors);
      }
    },

    async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
      ctx.waitUntil(announceNewTasks(env, new Date(controller.scheduledTime).toISOString(), content));
    },
  };
}
