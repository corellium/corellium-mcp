import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { currentRequestSignal, registerToolsWithRequestContext } from './requestContext';
import { coordinatorFetch } from './tls';

type Handler = (args: unknown, extra?: { signal?: AbortSignal }) => unknown;

/** The single registration entry point the wrapper patches, with loose args. */
type StubServer = { registerTool: (...args: unknown[]) => unknown };

/**
 * Stand-in for the McpServer the entry point patches: the wrapper only needs
 * the single registration entry point to hand out wrapped handlers.
 */
function patchedServer(): { server: StubServer; handlers: Handler[] } {
  const handlers: Handler[] = [];
  const server: StubServer = {
    registerTool: (...args: unknown[]) => {
      handlers.push(args[args.length - 1] as Handler);
      return {};
    },
  };
  registerToolsWithRequestContext(server as unknown as McpServer);
  return { server, handlers };
}

describe('tool request context', () => {
  it('exposes the MCP request signal to the handler, across awaits', async () => {
    const { server, handlers } = patchedServer();
    const seen: Array<AbortSignal | undefined> = [];
    server.registerTool('demo', {}, async () => {
      seen.push(currentRequestSignal());
      await Promise.resolve();
      seen.push(currentRequestSignal());
      return 'ok';
    });

    const controller = new AbortController();
    await expect(handlers[0]({}, { signal: controller.signal })).resolves.toBe('ok');
    expect(seen).toEqual([controller.signal, controller.signal]);
  });

  it('keeps concurrent requests on their own signals', async () => {
    const { server, handlers } = patchedServer();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const observed: Array<AbortSignal | undefined> = [];
    server.registerTool('demo', {}, async () => {
      await gate;
      const signal = currentRequestSignal();
      observed.push(signal);
      return signal;
    });

    const first = new AbortController();
    const second = new AbortController();
    const pending = [
      Promise.resolve(handlers[0]({}, { signal: first.signal })),
      Promise.resolve(handlers[0]({}, { signal: second.signal })),
    ];
    first.abort();
    release();
    expect(await Promise.all(pending)).toEqual([first.signal, second.signal]);
    expect(observed).toEqual([first.signal, second.signal]);
  });

  it('leaves the context empty for a call that carries no signal (stdio)', () => {
    const { server, handlers } = patchedServer();
    let signal: AbortSignal | undefined;
    server.registerTool('demo', {}, () => {
      signal = currentRequestSignal();
      return 'ok';
    });

    expect(handlers[0]({})).toBe('ok');
    expect(signal).toBeUndefined();
  });
});

describe('cancellation of in-flight coordinator calls', () => {
  let stalled: Server;
  let base: string;

  beforeAll(async () => {
    // Accepts the request and never answers: the coordinator call stays in
    // flight until something aborts it.
    stalled = createServer(() => {});
    stalled.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => stalled.once('listening', () => resolve()));
    base = `http://127.0.0.1:${(stalled.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    stalled.closeAllConnections();
    await new Promise<void>((resolve) => stalled.close(() => resolve()));
  });

  it('aborts the coordinator call started by a cancelled MCP request', async () => {
    const { server, handlers } = patchedServer();
    let markStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    server.registerTool('slow-tool', {}, async () => {
      const call = coordinatorFetch(`${base}/api/v3/projects?limit=1`);
      markStarted();
      return await call;
    });

    const controller = new AbortController();
    const pending = Promise.resolve(handlers[0]({}, { signal: controller.signal })).catch((error: unknown) => error);
    await started;
    controller.abort();

    const error = await pending;
    expect((error as Error).name).toBe('AbortError');
  });
});
