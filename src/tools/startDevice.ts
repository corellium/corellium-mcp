import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerStartDeviceTool(server: McpServer) {
  server.registerTool(
    'start-device',
    {
      title: 'Start Device',
      description: 'Start a device that is currently stopped.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to start.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.instances.start({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
