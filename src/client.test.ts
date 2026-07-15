import { CorelliumClient } from '@corellium/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCorelliumConfig, getCorelliumClient, getCorelliumConfig } from './client';

describe('createCorelliumConfig', () => {
  it('appends /api to the host', () => {
    const config = createCorelliumConfig('tok', 'https://example.corellium.com');
    expect(config.basePath).toBe('https://example.corellium.com/api');
  });

  it('strips trailing slashes before appending /api', () => {
    const config = createCorelliumConfig('tok', 'https://example.corellium.com/');
    expect(config.basePath).toBe('https://example.corellium.com/api');
  });

  it('carries the token as the bearer accessToken', async () => {
    const config = createCorelliumConfig('secret-token', 'https://x');
    const accessToken = config.accessToken;
    expect(accessToken).toBeDefined();
    await expect(accessToken?.('BearerAuth', [])).resolves.toBe('secret-token');
  });
});

describe('getCorelliumClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns a CorelliumClient', () => {
    const client = getCorelliumClient('tok-a', 'https://host-a');
    expect(client).toBeInstanceOf(CorelliumClient);
  });

  it('caches per token+host within the TTL', () => {
    const first = getCorelliumClient('tok-b', 'https://host-b');
    const second = getCorelliumClient('tok-b', 'https://host-b');
    expect(second).toBe(first);
  });

  it('isolates clients across tokens', () => {
    const a = getCorelliumClient('tok-c', 'https://host-c');
    const b = getCorelliumClient('tok-d', 'https://host-c');
    expect(b).not.toBe(a);
  });

  it('isolates clients across hosts', () => {
    const a = getCorelliumClient('tok-e', 'https://host-e1');
    const b = getCorelliumClient('tok-e', 'https://host-e2');
    expect(b).not.toBe(a);
  });

  it('expires cached clients after the TTL', () => {
    const first = getCorelliumClient('tok-f', 'https://host-f');
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    const second = getCorelliumClient('tok-f', 'https://host-f');
    expect(second).not.toBe(first);
  });
});

describe('getCorelliumConfig', () => {
  it('caches per token+host', () => {
    const first = getCorelliumConfig('tok-g', 'https://host-g');
    const second = getCorelliumConfig('tok-g', 'https://host-g');
    expect(second).toBe(first);
    expect(first.basePath).toBe('https://host-g/api');
  });
});
