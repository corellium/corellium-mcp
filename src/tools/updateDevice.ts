import type { InstanceBootOptions, PatchInstanceBody } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerUpdateDeviceTool(server: McpServer) {
  server.registerTool(
    'update-device',
    {
      title: 'Update Device',
      description: 'Update device properties such as name or boot options.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to update.'),
        name: z.string().optional().describe('New name for the device.'),
        bootOptions: z
          .record(z.unknown())
          .optional()
          .describe('Boot options object (e.g. { wifiMac, ssid0, modelId }).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (
      { instanceId, name, bootOptions }: { instanceId: string; name?: string; bootOptions?: Record<string, unknown> },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        const patchInstanceBody: PatchInstanceBody = {};
        if (name !== undefined) patchInstanceBody.name = name;
        if (bootOptions !== undefined) {
          patchInstanceBody.bootOptions = bootOptions as unknown as InstanceBootOptions;
        }
        const instance = await client.instances.patch({ instanceId, ...patchInstanceBody });
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
