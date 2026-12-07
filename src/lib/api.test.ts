// Die Leitung zum Worker: was aus einer Antwort wird, die nur halb ankommt.
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../../shared/api.ts';
import { ApiFailure, createTransport } from './api.ts';

/** Eine Antwort mit Erfolgsmeldung, deren Körper beim Lesen abbricht – wie bei einer Zeitgrenze mitten im Herunterladen. */
function brokenBody(): Response {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"id":"photo-1","jpeg":"/9j/'));
      controller.error(new DOMException('The operation timed out.', 'TimeoutError'));
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('Leitung', () => {
  it('bricht der Körper einer Erfolgsmeldung ab, gilt die Antwort als nicht angekommen – nie als leeres Ergebnis', async () => {
    const transport = createTransport('https://api.test', async () => brokenBody());
    await expect(transport.photo('token-0001', 'photo-1')).rejects.toMatchObject({ code: 'offline' });
    await expect(transport.sync('token-0001', { actions: [] })).rejects.toBeInstanceOf(ApiFailure);
  });

  it('ein Foto wird unter seiner id abgerufen, mit dem Token des Geräts', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const transport = createTransport('https://api.test', async (url, init) => {
      calls.push({ url: String(url), init: init! });
      return Response.json({ id: 'photo 1', jpeg: '/9j/AAAA' });
    });
    expect(await transport.photo('token-0001', 'photo 1')).toEqual({ id: 'photo 1', jpeg: '/9j/AAAA' });
    expect(calls[0]!.url).toBe(`https://api.test${ROUTES.photo.path}photo%201`);
    expect(calls[0]!.init.method).toBe('GET');
    expect(new Headers(calls[0]!.init.headers).get('Authorization')).toBe('Bearer token-0001');
  });

  it('eine Ablehnung des Servers bleibt eine Ablehnung, auch ohne lesbaren Körper', async () => {
    const transport = createTransport('https://api.test', async () => new Response('kaputt', { status: 404 }));
    await expect(transport.photo('token-0001', 'photo-1')).rejects.toMatchObject({ code: 'server_error' });
  });
});
