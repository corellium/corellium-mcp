import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerListAppsTool(server: McpServer) {
  server.registerTool(
    'list-apps',
    {
      title: 'List Apps',
      description: 'List all apps on the device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to list apps on. Must be a valid instance ID.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const apps = await client.agent.apps.list({ instanceId });
        return toolSuccess(apps);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
