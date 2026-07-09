import express from 'express';
import { randomUUID } from 'crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { verifyAccessToken } from '../auth/tokenVerifier';

interface HttpServerOptions {
  port: number;
  bindHost?: string;
  allowedOrigins?: string[];
}

// Sliding-window per-IP rate limit for /mcp requests.
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 300;

/**
 * Starts the MCP server with StreamableHTTP transport.
 * Each authenticated session gets its own transport and McpServer instance.
 */
export async function startHttpServer(
  createServer: () => McpServer,
  options: HttpServerOptions
): Promise<void> {
  const { port, bindHost = '127.0.0.1', allowedOrigins } = options;
  const app = express();
  app.use(express.json());

  // Map of sessionId → transport (for reconnects)
  const transports = new Map<string, StreamableHTTPServerTransport>();

  // Origin validation (DNS-rebinding protection): a browser-initiated request
  // carries an Origin header — reject it unless explicitly allowlisted.
  // Non-browser MCP clients send no Origin and pass through.
  const originGuard: express.RequestHandler = (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin || allowedOrigins?.includes(origin)) {
      next();
      return;
    }
    res.status(403).json({ error: 'Origin not allowed' });
  };

  // Per-IP sliding-window rate limit.
  const requestLog = new Map<string, number[]>();
  const rateLimit: express.RequestHandler = (req, res, next) => {
    const ip = req.ip ?? 'unknown';
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;
    const timestamps = (requestLog.get(ip) ?? []).filter((t) => t > windowStart);
    if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    timestamps.push(now);
    requestLog.set(ip, timestamps);
    // Drop stale IPs so the map doesn't grow unbounded
    if (requestLog.size > 10000) {
      for (const [key, ts] of requestLog) {
        if (!ts.some((t) => t > windowStart)) {
          requestLog.delete(key);
        }
      }
    }
    next();
  };

  // Bearer auth middleware — validates Corellium API tokens
  const bearerAuth = requireBearerAuth({ verifier: { verifyAccessToken } });
  const authMiddleware = [originGuard, rateLimit, bearerAuth];

  // Health check — no auth required
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', sessions: transports.size });
  });

  // MCP POST — initialize new session or handle existing
  app.post('/mcp', authMiddleware, async (req: express.Request, res: express.Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    try {
      if (sessionId && transports.has(sessionId)) {
        // Existing session
        await transports.get(sessionId)!.handleRequest(req, res, req.body);
        return;
      }

      if (!sessionId && isInitializeRequest(req.body)) {
        // New session
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            transports.set(sid, transport);
          },
          allowedOrigins,
          enableDnsRebindingProtection: !!allowedOrigins?.length,
        });

        transport.onclose = () => {
          if (transport.sessionId) {
            transports.delete(transport.sessionId);
          }
        };

        const server = createServer();
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      if (sessionId) {
        // Unknown or terminated session: 404 tells spec-conformant clients to
        // re-initialize (sessions are in-memory and vanish on restart).
        res.status(404).json({
          jsonrpc: '2.0',
          error: { code: -32001, message: 'Session not found' },
          id: null,
        });
        return;
      }

      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Bad Request: provide mcp-session-id or send initialize' },
        id: null,
      });
    } catch (err: any) {
      console.error('MCP request error:', err.message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  });

  // MCP GET — SSE stream for an existing session
  app.get('/mcp', authMiddleware, async (req: express.Request, res: express.Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !transports.has(sessionId)) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    await transports.get(sessionId)!.handleRequest(req, res);
  });

  // MCP DELETE — terminate session
  app.delete('/mcp', authMiddleware, async (req: express.Request, res: express.Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && transports.has(sessionId)) {
      await transports.get(sessionId)!.handleRequest(req, res);
    } else {
      res.status(404).json({ error: 'Session not found' });
    }
  });

  await new Promise<void>((resolve, reject) => {
    const httpServer = app.listen(port, bindHost, () => {
      console.error(`Corellium MCP server listening on http://${bindHost}:${port}/mcp`);
      resolve();
    });
    httpServer.on('error', reject);
  });
}
