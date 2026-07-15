import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerStopDeviceTool(server: McpServer) {
  server.registerTool(
    'stop-device',
    {
      title: 'Stop Device',
      description: 'Stop a running device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to stop.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.instances.stop({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
