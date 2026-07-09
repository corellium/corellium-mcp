import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { paginationSchema, PaginationArgs } from './pagination';

export function registerListTeamsTool(server: McpServer) {
  server.registerTool(
    'list-teams',
    {
      title: 'List Teams',
      description:
        'Lists teams in the organization. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: paginationSchema,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }: PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const teams = await client.teams.list({ limit, offset });
        return toolSuccess(teams);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
