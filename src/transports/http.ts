import { randomUUID } from 'node:crypto';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import express from 'express';
import { verifyAccessToken } from '../auth/tokenVerifier';

interface HttpServerOptions {
  port: number;
  bindHost?: string;
  allowedOrigins?: string[];
}

// Sliding-window per-IP rate limit for /mcp requests.
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 300;

// Idle sessions are reaped after this long with no request. Bounds the in-memory
// transports map so a client that initializes and disappears cannot accumulate
// sessions indefinitely (repeated initialize would otherwise grow it forever).
const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const SESSION_SWEEP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Starts the MCP server with StreamableHTTP transport.
 * Each authenticated session gets its own transport and McpServer instance.
 */
export async function startHttpServer(createServer: () => McpServer, options: HttpServerOptions): Promise<void> {
  const { port, bindHost = '127.0.0.1', allowedOrigins } = options;
  const app = express();
  app.use(express.json());

  // Turn body-parser JSON syntax errors into a JSON-RPC parse error rather than
  // Express's default HTML error page, so clients get a well-formed response.
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null });
      return;
    }
    next(err);
  });

  // Map of sessionId → { transport, lastSeen } (for reconnects + idle reaping).
  const transports = new Map<string, { transport: StreamableHTTPServerTransport; lastSeen: number }>();
  const touch = (sessionId: string) => {
    const entry = transports.get(sessionId);
    if (entry) entry.lastSeen = Date.now();
  };

  // Periodically close and drop sessions idle past the timeout.
  const sweep = setInterval(() => {
    const cutoff = Date.now() - SESSION_IDLE_TIMEOUT_MS;
    for (const [sessionId, entry] of transports) {
      if (entry.lastSeen < cutoff) {
        transports.delete(sessionId);
        void entry.transport.close();
      }
    }
  }, SESSION_SWEEP_INTERVAL_MS);
  sweep.unref?.();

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
        touch(sessionId);
        await transports.get(sessionId)?.transport.handleRequest(req, res, req.body);
        return;
      }

      if (!sessionId && isInitializeRequest(req.body)) {
        // New session
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            transports.set(sid, { transport, lastSeen: Date.now() });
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
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('MCP request error:', message);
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
    touch(sessionId);
    await transports.get(sessionId)?.transport.handleRequest(req, res);
  });

  // MCP DELETE — terminate session
  app.delete('/mcp', authMiddleware, async (req: express.Request, res: express.Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && transports.has(sessionId)) {
      await transports.get(sessionId)?.transport.handleRequest(req, res);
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
