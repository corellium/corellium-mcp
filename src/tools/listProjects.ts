import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListProjectsTool(server: McpServer) {
  server.registerTool(
    'list-projects',
    {
      title: 'List Projects',
      description: 'List all projects',
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (_args, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const projects = await client.v3.projects.list();
        return toolSuccess(projects);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
