import { describe, expect, it, vi } from 'vitest';
import { CorelliumClient } from '@corellium/sdk';

vi.mock('../config', () => ({
  CORELLIUM_API_KEY: '',
  CORELLIUM_API_HOST: '',
}));

import { getAuthFromExtra, getClientFromExtra } from './getClientFromExtra';

const authExtra = {
  authInfo: { token: 'user-token', clientId: 'user-1', scopes: [] },
};

describe('getClientFromExtra', () => {
  it('returns a CorelliumClient for an HTTP-mode auth token', () => {
    expect(getClientFromExtra(authExtra)).toBeInstanceOf(CorelliumClient);
  });

  it('throws without auth context when env vars are unset', () => {
    expect(() => getClientFromExtra(undefined)).toThrow(/No authentication context/);
  });
});

describe('getAuthFromExtra', () => {
  it('returns the raw token and default host in HTTP mode', () => {
    expect(getAuthFromExtra(authExtra)).toEqual({
      apiKey: 'user-token',
      apiHost: 'http://localhost:1111',
    });
  });

  it('throws without auth context when env vars are unset', () => {
    expect(() => getAuthFromExtra(undefined)).toThrow(/No authentication context/);
  });
});
