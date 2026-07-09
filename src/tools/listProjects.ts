import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { paginationSchema, PaginationArgs } from './pagination';

export function registerListProjectsTool(server: McpServer) {
  server.registerTool(
    'list-projects',
    {
      title: 'List Projects',
      description:
        'List projects. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: paginationSchema,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }: PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const projects = await client.projects.list({ limit, offset });
        return toolSuccess(projects);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
