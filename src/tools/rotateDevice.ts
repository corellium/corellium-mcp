import { RotateBodyOrientationEnum } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

// The documented MCP numbering (index = MCP value) mapped to the SDK's orientation enum:
// 1 portrait, 2 portrait upside-down, 3 landscape top-left, 4 landscape top-right.
const SDK_ORIENTATION = [
  RotateBodyOrientationEnum.NUMBER_1, // 0 portrait
  RotateBodyOrientationEnum.NUMBER_3, // 1 landscape-left
  RotateBodyOrientationEnum.NUMBER_2, // 2 portrait-upside-down
  RotateBodyOrientationEnum.NUMBER_4, // 3 landscape-right
] as const;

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
        await client.instances.rotate({ instanceId, orientation: SDK_ORIENTATION[orientation] });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
