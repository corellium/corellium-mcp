import { CORELLIUM_API_HOST } from '../config';

export interface AuthInfo {
  token: string;
  clientId: string;
  scopes: string[];
  expiresAt?: number;
  extra?: Record<string, unknown>;
}

/**
 * Validates a Corellium API token by making a lightweight call to the coordinator.
 * The coordinator handles API token → JWT exchange internally.
 * On success returns AuthInfo. On failure throws with a descriptive message.
 *
 * Self-signed coordinator TLS: node's fetch honors NODE_TLS_REJECT_UNAUTHORIZED=0
 * (MCP_TLS_REJECT_UNAUTHORIZED=0 is mapped onto it at startup in index.ts).
 */
export async function verifyAccessToken(token: string): Promise<AuthInfo> {
  const coordinatorUrl = process.env.MCP_COORDINATOR_URL || CORELLIUM_API_HOST || 'http://localhost:1111';

  let response: Response;
  try {
    response = await fetch(`${coordinatorUrl}/api/v1/projects`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
  } catch (error: any) {
    const message = error?.cause?.message || error?.message || String(error);
    console.error(`Token validation failed (coordinator: ${coordinatorUrl}):`, message);
    throw new Error(`Token validation failed: ${message}`);
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error('Invalid or expired Corellium API token');
  }
  if (!response.ok) {
    console.error(`Token validation failed (coordinator: ${coordinatorUrl}): HTTP ${response.status}`);
    throw new Error(`Token validation failed: HTTP ${response.status}`);
  }

  // Extract user identity from response if available
  const userId = response.headers.get('x-user-id') || 'corellium-user';

  return {
    token,
    clientId: userId,
    scopes: [],
  };
}
