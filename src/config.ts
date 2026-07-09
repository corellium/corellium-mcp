export const CORELLIUM_API_KEY = process.env.CORELLIUM_API_KEY || '';
export const CORELLIUM_API_HOST = process.env.CORELLIUM_API_HOST || '';

// HTTP transport config
export const MCP_PORT = parseInt(process.env.MCP_PORT || '3100', 10);
// Bind localhost unless explicitly widened (e.g. MCP_BIND_HOST=0.0.0.0 behind
// a reverse proxy or container ingress).
export const MCP_BIND_HOST = process.env.MCP_BIND_HOST || '127.0.0.1';
export const MCP_COORDINATOR_URL = process.env.MCP_COORDINATOR_URL || CORELLIUM_API_HOST || 'http://localhost:1111';
export const MCP_ALLOWED_ORIGINS = process.env.MCP_ALLOWED_ORIGINS
  ? process.env.MCP_ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  : undefined;

export const maskKey = (key: string) => (key ? key.slice(0, 4) + '...' + key.slice(-4) : '');
