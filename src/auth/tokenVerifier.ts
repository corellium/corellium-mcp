import { InvalidTokenError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { coordinatorUrl } from '../config';
import { hashToken } from '../client';
import { coordinatorFetch } from '../utils/tls';

export interface AuthInfo {
  token: string;
  clientId: string;
  scopes: string[];
  expiresAt?: number;
  extra?: Record<string, unknown>;
}

// How long a validated token is accepted before the next session re-checks it
// against the coordinator. Matches the client cache TTL (5 minutes).
const TOKEN_VALIDITY_SECONDS = 5 * 60;

/**
 * Validates a Corellium API token by making a lightweight authenticated call to
 * the coordinator (which handles API token → JWT exchange internally).
 *
 * On success returns AuthInfo. On an invalid/expired token throws
 * InvalidTokenError so the bearer-auth middleware responds 401 with a
 * WWW-Authenticate challenge (a spec-conformant client then re-authenticates);
 * a genuine coordinator/network fault throws a plain Error (surfaced as 500).
 *
 * Self-signed coordinator TLS is opted in with MCP_TLS_REJECT_UNAUTHORIZED=0,
 * scoped to this fetch via coordinatorFetch — not the whole process.
 */
export async function verifyAccessToken(token: string): Promise<AuthInfo> {
  const url = coordinatorUrl();

  let response: Response;
  try {
    // Cheapest authenticated v3 listing the tools themselves depend on, so a
    // successful check also proves the tools' own API version is reachable:
    // the coordinator removed its v1 project alias, and `/api/v1/projects` now
    // answers 404 to every caller whatever the token. limit=1 keeps the
    // liveness probe cheap; we only need the auth outcome.
    response = await coordinatorFetch(`${url}/api/v3/projects?limit=1`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Token validation failed (coordinator: ${url}):`, message);
    throw new Error(`Token validation failed: ${message}`);
  }

  if (response.status === 401 || response.status === 403) {
    throw new InvalidTokenError('Invalid or expired Corellium API token');
  }
  if (!response.ok) {
    console.error(`Token validation failed (coordinator: ${url}): HTTP ${response.status}`);
    throw new Error(`Token validation failed: HTTP ${response.status}`);
  }

  // The coordinator exposes no current-user route and no user-id response
  // header, so identity is the token's own stable digest: it separates tenants
  // for logging and session binding without ever echoing the credential.
  const clientId = hashToken(token);

  // The coordinator exchanges the API token for a JWT internally and does not
  // expose an expiry, but the MCP bearer-auth middleware requires expiresAt.
  // Set a short validity window so the token is re-checked against the
  // coordinator on the next session after it lapses (seconds since epoch).
  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_VALIDITY_SECONDS;

  return {
    token,
    clientId,
    scopes: [],
    expiresAt,
  };
}
