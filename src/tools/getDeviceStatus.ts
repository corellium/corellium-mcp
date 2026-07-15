import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerGetDeviceStatusTool(server: McpServer) {
  server.registerTool(
    'get-device-status',
    {
      title: 'Get Device Status',
      description: 'Get the status of the device.',
      inputSchema: {
        instanceId: z
          .string()
          .describe('The instance ID of the device to get the status of. Must be a valid instance ID.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const state = await client.instances.getState({ instanceId });
        return toolSuccess(state);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
