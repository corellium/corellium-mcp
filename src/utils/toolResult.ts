import { FetchError, RequiredError, ResponseError } from '@corellium/sdk';

interface TextContent {
  type: 'text';
  text: string;
  [key: string]: unknown;
}

export interface ToolResult {
  content: TextContent[];
  isError?: boolean;
  [key: string]: unknown;
}

/**
 * Wraps a successful API result as MCP text content.
 */
export function toolSuccess(data: unknown): ToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data) }],
  };
}

/**
 * Maps an error to MCP error content with `isError: true`.
 *
 * - ResponseError (non-2xx): includes the HTTP status and the response body.
 * - RequiredError (missing required param): includes the field name.
 * - FetchError / anything else: the error message.
 */
export async function toolError(error: unknown): Promise<ToolResult> {
  let payload: Record<string, unknown>;

  if (error instanceof ResponseError) {
    let details: unknown;
    try {
      const text = await error.response.text();
      try {
        details = JSON.parse(text);
      } catch {
        details = text;
      }
    } catch {
      details = undefined;
    }
    payload = {
      error: `HTTP ${error.response.status} ${error.response.statusText}`.trim(),
      status: error.response.status,
      details,
    };
  } else if (error instanceof RequiredError) {
    payload = { error: error.message, field: error.field };
  } else if (error instanceof FetchError) {
    payload = { error: error.cause.message || error.message };
  } else if (error instanceof Error) {
    payload = { error: error.message };
  } else {
    payload = { error: String(error) };
  }

  console.error('Tool call failed:', payload.error);
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify(payload) }],
  };
}
