import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { coordinatorFetch } from './tls';

/** A server that records the requests it receives and answers as instructed. */
function listening(handler: Parameters<typeof createServer>[1]): Promise<{ server: Server; url: string }> {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  return new Promise((resolve) => {
    server.once('listening', () =>
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }),
    );
  });
}

describe('coordinatorFetch', () => {
  let servers: Server[] = [];

  beforeEach(() => {
    servers = [];
  });

  afterEach(async () => {
    for (const server of servers) {
      server.closeAllConnections();
    }
    await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  });

  async function start(handler: Parameters<typeof createServer>[1]): Promise<string> {
    const { server, url } = await listening(handler);
    servers.push(server);
    return url;
  }

  it('refuses a redirect instead of re-sending the credential to its target', async () => {
    let targetHits = 0;
    const target = await start((_req, res) => {
      targetHits += 1;
      res.end('{}');
    });
    // A coordinator URL that redirects is a misconfiguration (or an attempt to
    // harvest the Bearer token): fail loudly rather than follow it.
    const redirector = await start((_req, res) => {
      res.writeHead(302, { location: `${target}/api/v3/projects` });
      res.end();
    });

    const request = coordinatorFetch(`${redirector}/api/v3/projects`, { headers: { Authorization: 'Bearer secret' } });
    await expect(request).rejects.toThrow();
    expect(targetHits).toBe(0);
  });

  it('aborts an in-flight call when the caller signal aborts', async () => {
    const stalled = await start(() => {});
    const controller = new AbortController();
    const pending = coordinatorFetch(`${stalled}/api/v3/projects`, { signal: controller.signal }).catch(
      (error: unknown) => error,
    );
    controller.abort();
    expect(((await pending) as Error).name).toBe('AbortError');
  });

  it('returns the coordinator response body on success', async () => {
    const ok = await start((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"results":[]}');
    });
    const response = await coordinatorFetch(`${ok}/api/v3/projects?limit=1`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [] });
  });
});
