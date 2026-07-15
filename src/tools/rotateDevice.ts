import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerRotateDeviceTool(server: McpServer) {
  server.registerTool(
    'rotate-device',
    {
      title: 'Rotate Device',
      description: 'Rotate the device to a specified orientation.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to rotate.'),
        orientation: z
          .number()
          .int()
          .min(0)
          .max(3)
          .describe('Rotation: 0=portrait, 1=landscape-left, 2=portrait-upside-down, 3=landscape-right.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, orientation }: { instanceId: string; orientation: number }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.instances.rotate({ instanceId, rotateBody: { orientation } });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
