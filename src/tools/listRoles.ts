import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { paginationSchema, PaginationArgs } from './pagination';

export function registerListRolesTool(server: McpServer) {
  server.registerTool(
    'list-roles',
    {
      title: 'List Roles',
      description:
        'Lists roles that can be assigned to users on projects. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: paginationSchema,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }: PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const roles = await client.roles.list({ limit, offset });
        return toolSuccess(roles);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
