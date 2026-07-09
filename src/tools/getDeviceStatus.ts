import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { z } from 'zod';

export function registerGetDeviceStatusTool(server: McpServer) {
  server.registerTool(
    'get-device-status',
    {
      title: 'Get Device Status',
      description:
        'Get the status of the device.',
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
        const state = await client.v3.instances.getState({ instanceId });
        return toolSuccess(state);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
