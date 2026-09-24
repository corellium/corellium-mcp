import { Agent, type Dispatcher } from 'undici';
import { MCP_TLS_REJECT_UNAUTHORIZED } from '../config';
import { currentRequestSignal } from './requestContext';

/**
 * When MCP_TLS_REJECT_UNAUTHORIZED=0, the coordinator is served over a
 * self-signed certificate. Rather than disabling TLS verification for the whole
 * process (NODE_TLS_REJECT_UNAUTHORIZED=0 affects every outbound connection,
 * including ones to third parties), we scope the relaxed verification to the
 * SDK/token-verifier fetches by attaching a dedicated undici dispatcher.
 *
 * Returns undefined when verification is enabled (the default), so callers fall
 * back to Node's global dispatcher with normal certificate checking.
 */
let cachedDispatcher: Dispatcher | undefined;

export function getCoordinatorDispatcher(): Dispatcher | undefined {
  if (MCP_TLS_REJECT_UNAUTHORIZED !== false) {
    return undefined;
  }
  if (!cachedDispatcher) {
    cachedDispatcher = new Agent({ connect: { rejectUnauthorized: false } });
  }
  return cachedDispatcher;
}

// Default per-request timeout for coordinator/API calls so a hung upstream can
// never block a tool invocation indefinitely. Callers that pass their own
// AbortSignal (e.g. the token verifier) keep it.
const DEFAULT_REQUEST_TIMEOUT_MS = 120_000; // 2 minutes

/**
 * A `fetch` wrapper for all coordinator/API calls. It
 * 1. scopes self-signed TLS relaxation to these requests via a dedicated undici
 *    dispatcher when opted in (never touches process-wide TLS settings),
 * 2. applies a default request timeout so a stalled upstream cannot hang a tool
 *    call forever, and additionally aborts on the MCP request's signal so a
 *    cancelled tool call cancels the Corellium call it started,
 * 3. refuses redirects outright.
 *
 * Use this instead of the global `fetch`.
 */
export const coordinatorFetch: typeof fetch = (input, init) => {
  const dispatcher = getCoordinatorDispatcher();
  const requestSignal = currentRequestSignal();
  const timeoutSignal = init?.signal ?? AbortSignal.timeout(DEFAULT_REQUEST_TIMEOUT_MS);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
  // `dispatcher` is a valid RequestInit field for Node's fetch (undici) but is
  // not in the DOM lib types, so widen the init object here.
  //
  // A redirect is an error, not something to follow: the Authorization header
  // carries a user's Corellium credential, and following a redirect the
  // coordinator answers with would send that credential to whatever host it
  // names. A misconfigured coordinator URL now fails loudly instead.
  return fetch(input, {
    ...init,
    signal,
    redirect: 'error',
    ...(dispatcher ? { dispatcher } : {}),
  } as RequestInit);
};
