import { AsyncLocalStorage } from 'node:async_hooks';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

/**
 * The abort signal of the MCP request currently being handled.
 *
 * The MCP SDK creates one AbortController per JSON-RPC request and hands its
 * signal to the tool handler as `extra.signal`; it aborts that controller when
 * the client cancels the call (`notifications/cancelled`) or when the transport
 * closes. Tool handlers do not pass the signal to the SDK themselves, so it is
 * published here and read back by the coordinator fetch wrapper
 * (src/utils/tls.ts) when it starts the outbound request: a cancelled MCP call
 * then cancels the Corellium call it started instead of leaving it running for
 * the full request timeout.
 *
 * AsyncLocalStorage keeps that context per request, so concurrent calls from
 * different users never see each other's signal.
 */
const requestSignals = new AsyncLocalStorage<AbortSignal>();

/** The abort signal of the MCP request in flight, if any. */
export function currentRequestSignal(): AbortSignal | undefined {
  return requestSignals.getStore();
}

type AnyToolHandler = (...args: unknown[]) => unknown;

/** Runs a tool handler inside the request-signal context of the call it serves. */
function withRequestSignal(handler: AnyToolHandler): AnyToolHandler {
  return (...args: unknown[]) => {
    const extra = args[1] as { signal?: AbortSignal } | undefined;
    const signal = extra?.signal;
    return signal ? requestSignals.run(signal, () => handler(...args)) : handler(...args);
  };
}

/**
 * Wraps every tool registered on `server` so its handler runs with the request
 * signal in scope. Called once, before the tool modules register anything.
 *
 * This patches the single registration entry point instead of asking ~190 tool
 * modules to thread `extra.signal` through each SDK call, which keeps the
 * cancellation mechanism in one place and out of the domain modules.
 */
export function registerToolsWithRequestContext(server: McpServer): void {
  const registerTool = server.registerTool.bind(server) as (...args: unknown[]) => unknown;

  server.registerTool = ((...args: unknown[]) => {
    const handler = args[args.length - 1];
    if (typeof handler === 'function') {
      args[args.length - 1] = withRequestSignal(handler as AnyToolHandler);
    }
    return registerTool(...args);
  }) as McpServer['registerTool'];
}
