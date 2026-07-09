import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListProjectDevicesTool(server: McpServer) {
  server.registerTool(
    'list-project-devices',
    {
      title: 'List Project Devices',
      description: 'Lists all devices belonging to a specific project.',
      inputSchema: {
        projectId: z.string().describe('The project ID to list devices for.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ projectId }: { projectId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const devices = await client.v3.projects.listInstances({ projectId });
        return toolSuccess(devices);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
