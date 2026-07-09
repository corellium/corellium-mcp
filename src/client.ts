import { createHash } from 'node:crypto';
import { Configuration, CorelliumClient } from '@corellium/sdk';
import { coordinatorFetch } from './utils/tls';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * TTL cache keyed by token hash. Avoids re-instantiating the client (and its
 * per-tag API classes) for every tool invocation from the same user.
 */
class TtlCache<T> {
  private entries = new Map<string, { value: T; createdAt: number }>();

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) {
      return undefined;
    }
    if (Date.now() - entry.createdAt >= CACHE_TTL_MS) {
      // Evict on read so expired entries never linger.
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    this.entries.set(key, { value, createdAt: Date.now() });
    // Prune expired entries periodically
    if (this.entries.size > 50) {
      const now = Date.now();
      for (const [k, v] of this.entries) {
        if (now - v.createdAt >= CACHE_TTL_MS) {
          this.entries.delete(k);
        }
      }
    }
  }
}

const clientCache = new TtlCache<CorelliumClient>();
const configCache = new TtlCache<Configuration>();

/**
 * Stable, non-reversible key for a token (+host). Used both to key the client
 * cache and to scope per-tool response caches to a single tenant so cached data
 * is never served across users in HTTP multi-user mode.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex').slice(0, 16);
}

/**
 * Builds the SDK Configuration for a token + host. The spec's server URL is
 * `https://{host}/api` and every operation path starts with `/v{n}/...`, so the
 * basePath is the API host with the `/api` suffix.
 */
export function createCorelliumConfig(token: string, apiHost: string): Configuration {
  return new Configuration({
    basePath: `${apiHost.replace(/\/+$/, '')}/api`,
    accessToken: token,
    // Route SDK requests through coordinatorFetch so self-signed TLS relaxation
    // (MCP_TLS_REJECT_UNAUTHORIZED=0) is scoped to Corellium calls, not global.
    fetchApi: coordinatorFetch,
  });
}

/**
 * Returns a Corellium SDK client for the given API token and host.
 * Clients are cached by token hash with a 5-minute TTL.
 */
export function getCorelliumClient(token: string, apiHost: string): CorelliumClient {
  const key = hashToken(token + apiHost);
  const cached = clientCache.get(key);
  if (cached) {
    return cached;
  }
  const client = new CorelliumClient(createCorelliumConfig(token, apiHost));
  clientCache.set(key, client);
  return client;
}

/**
 * Returns the SDK Configuration for the given API token and host, for tools
 * that must instantiate a tag *Api class directly (Raw response variants).
 * Configurations are cached by token hash with a 5-minute TTL.
 */
export function getCorelliumConfig(token: string, apiHost: string): Configuration {
  const key = hashToken(token + apiHost);
  const cached = configCache.get(key);
  if (cached) {
    return cached;
  }
  const config = createCorelliumConfig(token, apiHost);
  configCache.set(key, config);
  return config;
}
