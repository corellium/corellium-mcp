import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerUnpauseDeviceTool(server: McpServer) {
  server.registerTool(
    'unpause-device',
    {
      title: 'Unpause Device',
      description: 'Resume a paused device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to unpause.'),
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
        await client.v3.instances.unpause({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
