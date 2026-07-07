import { describe, expect, it, vi } from 'vitest';
import { CorelliumClient } from '@corellium/sdk';

vi.mock('../config', () => ({
  CORELLIUM_API_KEY: '',
  CORELLIUM_API_HOST: '',
}));

import { getClientFromExtra, getConfigFromExtra } from './getClientFromExtra';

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

describe('getConfigFromExtra', () => {
  it('returns a Configuration with the default host basePath in HTTP mode', () => {
    expect(getConfigFromExtra(authExtra).basePath).toBe('http://localhost:1111/api');
  });

  it('throws without auth context when env vars are unset', () => {
    expect(() => getConfigFromExtra(undefined)).toThrow(/No authentication context/);
  });
});
