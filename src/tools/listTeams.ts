import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListTeamsTool(server: McpServer) {
  server.registerTool(
    'list-teams',
    {
      title: 'List Teams',
      description: 'Lists all teams in the organization.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (_args, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const teams = await client.v3.teams.list();
        return toolSuccess(teams);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
