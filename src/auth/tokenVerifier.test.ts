import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The verifier calls coordinatorFetch; stub it so no real network happens.
const fetchMock = vi.fn();
vi.mock('../utils/tls', () => ({
  coordinatorFetch: (...args: unknown[]) => fetchMock(...args),
}));

import { verifyAccessToken } from './tokenVerifier';

beforeEach(() => {
  fetchMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.env.MCP_COORDINATOR_URL = 'https://coordinator.test';
});

afterEach(() => {
  delete process.env.MCP_COORDINATOR_URL;
});

describe('verifyAccessToken', () => {
  it('probes the v3 projects endpoint on the configured coordinator', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"results":[],"count":0}', { status: 200 }));
    await verifyAccessToken('good-token');
    // v1's project alias is gone from the coordinator: `/api/v1/projects`
    // answers 404 for every token, so probing it would have made this check
    // pass or fail for reasons unrelated to the credential.
    expect(fetchMock).toHaveBeenCalledWith(
      'https://coordinator.test/api/v3/projects?limit=1',
      expect.objectContaining({ headers: { Authorization: 'Bearer good-token' } }),
    );
  });

  it('returns AuthInfo with a numeric expiresAt and a non-reversible identity', async () => {
    fetchMock.mockResolvedValueOnce(new Response('[]', { status: 200 }));
    const info = await verifyAccessToken('good-token');
    expect(info.token).toBe('good-token');
    // Identity is the token's digest: stable per tenant, never the credential.
    expect(info.clientId).toMatch(/^[0-9a-f]{16}$/);
    expect(info.clientId).not.toContain('good-token');
    // The MCP bearer-auth middleware rejects tokens without a numeric expiry.
    expect(typeof info.expiresAt).toBe('number');
    expect(info.expiresAt).toBeGreaterThan(Date.now() / 1000);
  });

  it('gives different tokens different identities', async () => {
    fetchMock.mockResolvedValue(new Response('[]', { status: 200 }));
    const a = await verifyAccessToken('token-a');
    const b = await verifyAccessToken('token-b');
    expect(a.clientId).not.toBe(b.clientId);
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
