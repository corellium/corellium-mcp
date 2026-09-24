import type { Configuration, CorelliumClient } from '@corellium/sdk';
import { getCorelliumClient, getCorelliumConfig, hashToken } from '../client';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY, MCP_HTTP_MODE, coordinatorUrl } from '../config';

/**
 * Auth info shape from the MCP SDK's RequestHandlerExtra.
 * Defined here to avoid importing MCP SDK types in every tool.
 */
interface AuthInfo {
  token: string;
  clientId: string;
  scopes: string[];
  expiresAt?: number;
  extra?: Record<string, unknown>;
}

interface ToolExtra {
  authInfo?: AuthInfo;
  [key: string]: unknown;
}

/**
 * True when the tool call arrived over the HTTP transport (the bearer-auth
 * middleware populated `extra.authInfo`). stdio calls have no `authInfo`.
 * Used to gate tools that touch the server's local filesystem, which is safe
 * for a single local user but a remote read/write primitive over HTTP.
 */
export function isHttpRequest(extra?: ToolExtra): boolean {
  return !!extra?.authInfo?.token;
}

/**
 * Resolves the auth context from a tool handler's `extra` parameter.
 *
 * - HTTP mode: uses the user's token from extra.authInfo against the same
 *   coordinator URL the bearer-auth middleware validated it with
 * - stdio mode: falls back to the global CORELLIUM_API_KEY env var
 */
function resolveAuth(extra?: ToolExtra): { token: string; apiHost: string } {
  // HTTP mode: per-user token from auth middleware
  if (extra?.authInfo?.token) {
    return { token: extra.authInfo.token, apiHost: coordinatorUrl() };
  }

  // HTTP mode without a per-request credential must fail: falling through to a
  // process-wide service token here would serve one operator's identity to
  // every caller of this multi-user server.
  if (MCP_HTTP_MODE) {
    throw new Error(
      'No per-user authentication context available. HTTP mode requires a Bearer token on every request ' +
        'and never falls back to CORELLIUM_API_KEY.',
    );
  }

  // stdio mode: global token from environment
  if (CORELLIUM_API_KEY && CORELLIUM_API_HOST) {
    return { token: CORELLIUM_API_KEY, apiHost: CORELLIUM_API_HOST };
  }

  throw new Error(
    'No authentication context available. In HTTP mode, provide a Bearer token. ' +
      'In stdio mode, set CORELLIUM_API_KEY and CORELLIUM_API_HOST environment variables.',
  );
}

/**
 * Returns a Corellium SDK client scoped to the authenticated user.
 */
export function getClientFromExtra(extra?: ToolExtra): CorelliumClient {
  const { token, apiHost } = resolveAuth(extra);
  return getCorelliumClient(token, apiHost);
}

/**
 * Returns the SDK Configuration scoped to the authenticated user, for tools
 * that instantiate a tag *Api class directly (Raw response variants).
 */
export function getConfigFromExtra(extra?: ToolExtra): Configuration {
  const { token, apiHost } = resolveAuth(extra);
  return getCorelliumConfig(token, apiHost);
}

/**
 * Stable per-tenant cache key for the resolved auth context. Tools with their
 * own response caches must namespace entries by this value so one user never
 * sees another user's cached data in HTTP multi-user mode.
 */
export function getTenantKey(extra?: ToolExtra): string {
  const { token, apiHost } = resolveAuth(extra);
  return hashToken(token + apiHost);
}
