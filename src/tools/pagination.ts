import { z } from 'zod';

/**
 * Shared input-schema fields for tools that call a v3 list endpoint. The v3 API
 * returns paginated envelopes ({ results, count, total, limit, offset, hasMore });
 * exposing limit/offset lets callers page past the first result set.
 */
export const paginationSchema = {
  limit: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Maximum number of results to return (server default applies if omitted).'),
  offset: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe('Number of results to skip, for paging past the first page.'),
};

export interface PaginationArgs {
  limit?: number;
  offset?: number;
}
