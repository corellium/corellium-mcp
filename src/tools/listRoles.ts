import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListRolesTool(server: McpServer) {
  server.registerTool(
    'list-roles',
    {
      title: 'List Roles',
      description: 'Lists all available roles that can be assigned to users on projects.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (_args, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const roles = await client.v3.roles.list();
        return toolSuccess(roles);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
