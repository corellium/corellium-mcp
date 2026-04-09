import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';

export function registerListProjectsTool(server: McpServer) {
  server.registerTool(
    'list-projects',
    {
      title: 'List Projects',
      description: 'List all projects',
    },
    async (_args, extra) => {
      const corellium = getClientFromExtra(extra);
      const projects = await corellium.projects.list();
      return {
        content: [{ type: 'text', text: JSON.stringify(projects) }],
      };
    }
  );
}
