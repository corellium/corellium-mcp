import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerListUsersTool(server: McpServer) {
  server.registerTool(
    'list-users',
    {
      title: 'List Users',
      description: 'Lists all users. Requires administrator privileges.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (_args, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const teams = await client.teams.list();
        // Every user in the domain is a member of the implicit "all-users" team.
        const allUsers = teams.results.find((team) => team.id === 'all-users')?.users ?? [];
        return toolSuccess(allUsers);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
