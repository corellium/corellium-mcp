import { CorelliumClient } from '@corellium/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Reconfigurable per test: the interesting regression is that HTTP mode must
// NOT fall back to a service credential that happens to be in the environment.
const config = vi.hoisted(() => ({
  CORELLIUM_API_KEY: '',
  CORELLIUM_API_HOST: '',
  MCP_HTTP_MODE: true,
  coordinatorUrl: 'https://coordinator.test',
}));

vi.mock('../config', () => ({
  get CORELLIUM_API_KEY() {
    return config.CORELLIUM_API_KEY;
  },
  get CORELLIUM_API_HOST() {
    return config.CORELLIUM_API_HOST;
  },
  get MCP_HTTP_MODE() {
    return config.MCP_HTTP_MODE;
  },
  coordinatorUrl: () => config.coordinatorUrl,
}));

import { getClientFromExtra, getConfigFromExtra } from './getClientFromExtra';

const authExtra = {
  authInfo: { token: 'user-token', clientId: 'user-1', scopes: [] },
};

beforeEach(() => {
  config.CORELLIUM_API_KEY = '';
  config.CORELLIUM_API_HOST = '';
  config.MCP_HTTP_MODE = true;
  config.coordinatorUrl = 'https://coordinator.test';
});

describe('getClientFromExtra', () => {
  it('returns a CorelliumClient for an HTTP-mode auth token', () => {
    expect(getClientFromExtra(authExtra)).toBeInstanceOf(CorelliumClient);
  });

  it('throws without auth context when env vars are unset', () => {
    config.MCP_HTTP_MODE = false;
    expect(() => getClientFromExtra(undefined)).toThrow(/No authentication context/);
  });

  it('never falls back to the service token in HTTP mode', () => {
    config.CORELLIUM_API_KEY = 'service-key';
    config.CORELLIUM_API_HOST = 'https://service-host.test';
    expect(() => getClientFromExtra(undefined)).toThrow(/never falls back to CORELLIUM_API_KEY/);
    expect(() => getConfigFromExtra(undefined)).toThrow(/never falls back to CORELLIUM_API_KEY/);
  });

  it('still uses the service token in stdio mode', () => {
    config.MCP_HTTP_MODE = false;
    config.CORELLIUM_API_KEY = 'service-key';
    config.CORELLIUM_API_HOST = 'https://service-host.test';
    expect(getClientFromExtra(undefined)).toBeInstanceOf(CorelliumClient);
  });
});

describe('getConfigFromExtra', () => {
  it('targets the coordinator URL the bearer middleware validated against', () => {
    expect(getConfigFromExtra(authExtra).basePath).toBe('https://coordinator.test/api');
  });

  it('follows MCP_COORDINATOR_URL rather than a stale separate host', () => {
    config.CORELLIUM_API_HOST = 'http://localhost:1111';
    config.coordinatorUrl = 'https://ztest-1.corellium.co';
    expect(getConfigFromExtra(authExtra).basePath).toBe('https://ztest-1.corellium.co/api');
  });

  it('throws without auth context when env vars are unset', () => {
    config.MCP_HTTP_MODE = false;
    expect(() => getConfigFromExtra(undefined)).toThrow(/No authentication context/);
  });
});

afterEach(() => {
  config.CORELLIUM_API_KEY = '';
  config.CORELLIUM_API_HOST = '';
});
