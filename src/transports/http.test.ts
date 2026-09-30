import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { OAuthTokenVerifier } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHttpApp } from './http';

const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
};

const TOOLS_LIST = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} };

const verifier: OAuthTokenVerifier = {
  verifyAccessToken: async (token) => ({
    token,
    clientId: `client-${token}`,
    scopes: [],
    expiresAt: Math.floor(Date.now() / 1000) + 60,
  }),
};

function headers(token: string, sessionId?: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    ...(sessionId ? { 'mcp-session-id': sessionId } : {}),
  };
}

describe('HTTP transport session isolation', () => {
  let server: Server;
  let base: string;

  beforeEach(async () => {
    const app = createHttpApp(() => new McpServer({ name: 'test-mcp', version: '0.0.0' }), { verifier });
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function initialize(token: string): Promise<string> {
    const response = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: headers(token),
      body: JSON.stringify(INITIALIZE),
    });
    expect(response.status).toBe(200);
    const sessionId = response.headers.get('mcp-session-id');
    await response.text();
    expect(sessionId).toBeTruthy();
    return sessionId as string;
  }

  function call(token: string, method: string, sessionId: string): Promise<Response> {
    return fetch(`${base}/mcp`, {
      method,
      headers: headers(token, sessionId),
      ...(method === 'POST' ? { body: JSON.stringify(TOOLS_LIST) } : {}),
    });
  }

  it('serves requests from the credential that opened the session', async () => {
    const sessionId = await initialize('token-a');
    const response = await call('token-a', 'POST', sessionId);
    expect(response.status).toBe(200);
    await response.text();
  });

  it('rejects a second credential POSTing to that session', async () => {
    const sessionId = await initialize('token-a');
    const response = await call('token-b', 'POST', sessionId);
    expect(response.status).toBe(403);
    await response.text();
  });

  it('rejects a second credential reading the session SSE stream', async () => {
    const sessionId = await initialize('token-a');
    const response = await call('token-b', 'GET', sessionId);
    expect(response.status).toBe(403);
    await response.text();
  });

  it('rejects a second credential terminating the session, and leaves it usable', async () => {
    const sessionId = await initialize('token-a');
    await (await call('token-b', 'DELETE', sessionId)).text();

    const stillOwned = await call('token-a', 'POST', sessionId);
    expect(stillOwned.status).toBe(200);
    await stillOwned.text();
  });

  it('terminates the session for its own credential', async () => {
    const sessionId = await initialize('token-a');
    const response = await call('token-a', 'DELETE', sessionId);
    expect(response.status).toBe(200);
    await response.text();

    const afterDelete = await call('token-a', 'POST', sessionId);
    expect(afterDelete.status).toBe(404);
    await afterDelete.text();
  });

  it('answers an unknown session id with 404 and no auth-free access', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    await expect(call('token-a', 'DELETE', unknown)).resolves.toHaveProperty('status', 404);

    const anonymous = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(TOOLS_LIST),
    });
    expect(anonymous.status).toBe(401);
    await anonymous.text();
  });

  it('exposes an unauthenticated health check reporting the session count', async () => {
    await initialize('token-a');
    const response = await fetch(`${base}/health`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok', sessions: 1 });
  });
});
