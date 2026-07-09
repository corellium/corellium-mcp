import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { z } from 'zod';

export function registerListAppsTool(server: McpServer) {
  server.registerTool(
    'list-apps',
    {
      title: 'List Apps',
      description:
        'List all apps on the device.',
      inputSchema: {
        instanceId: z
          .string()
          .describe('The instance ID of the device to list apps on. Must be a valid instance ID.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const apps = await client.v3.agent.apps.list({ instanceId });
        return toolSuccess(apps);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
