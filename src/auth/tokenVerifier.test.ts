import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';

// The verifier calls coordinatorFetch; stub it so no real network happens.
const fetchMock = vi.fn();
vi.mock('../utils/tls', () => ({
  coordinatorFetch: (...args: unknown[]) => fetchMock(...args),
}));

import { verifyAccessToken } from './tokenVerifier';

beforeEach(() => {
  fetchMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.env.CORELLIUM_API_HOST = 'https://example.test';
});

afterEach(() => {
  delete process.env.CORELLIUM_API_HOST;
});

describe('verifyAccessToken', () => {
  it('returns AuthInfo with a numeric expiresAt on a 200 response', async () => {
    fetchMock.mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'x-user-id': 'u-1' } }));
    const info = await verifyAccessToken('good-token');
    expect(info.token).toBe('good-token');
    expect(info.clientId).toBe('u-1');
    // The MCP bearer-auth middleware rejects tokens without a numeric expiry.
    expect(typeof info.expiresAt).toBe('number');
    expect(info.expiresAt).toBeGreaterThan(Date.now() / 1000);
  });

  it('throws InvalidTokenError (→ HTTP 401) on a 401 from the coordinator', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 401 }));
    await expect(verifyAccessToken('bad-token')).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it('throws InvalidTokenError on a 403 from the coordinator', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 403 }));
    await expect(verifyAccessToken('forbidden-token')).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it('throws a plain Error (→ HTTP 500) on a genuine coordinator fault', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }));
    const err = await verifyAccessToken('t').catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(InvalidTokenError);
  });

  it('throws a plain Error when the coordinator is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const err = await verifyAccessToken('t').catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(InvalidTokenError);
  });
});
