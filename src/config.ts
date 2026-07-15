export const CORELLIUM_API_KEY = process.env.CORELLIUM_API_KEY || '';
export const CORELLIUM_API_HOST = process.env.CORELLIUM_API_HOST || '';

// HTTP transport config
export const MCP_PORT = parseInt(process.env.MCP_PORT || '3100', 10);
// Bind localhost unless explicitly widened (e.g. MCP_BIND_HOST=0.0.0.0 behind
// a reverse proxy or container ingress).
export const MCP_BIND_HOST = process.env.MCP_BIND_HOST || '127.0.0.1';
export const MCP_ALLOWED_ORIGINS = process.env.MCP_ALLOWED_ORIGINS
  ? process.env.MCP_ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  : undefined;

// true (default) keeps TLS certificate verification on; set the env var to "0"
// to accept a self-signed coordinator certificate. The relaxed setting is
// scoped to coordinator/API fetches (see src/utils/tls.ts), not the process.
export const MCP_TLS_REJECT_UNAUTHORIZED = process.env.MCP_TLS_REJECT_UNAUTHORIZED !== '0';

/**
 * Single source of truth for the coordinator base URL used to validate Bearer
 * tokens in HTTP mode. Prefers MCP_COORDINATOR_URL, then CORELLIUM_API_HOST,
 * then the controller-local default. Read via this helper everywhere so the
 * fallback chain is defined once.
 */
export function coordinatorUrl(): string {
  return process.env.MCP_COORDINATOR_URL || CORELLIUM_API_HOST || 'http://localhost:1111';
}

export const maskKey = (key: string) => (key ? `${key.slice(0, 4)}...${key.slice(-4)}` : '');
