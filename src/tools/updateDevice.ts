import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { InstanceBootOptions, PatchInstanceOptions } from '@corellium/sdk';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerUpdateDeviceTool(server: McpServer) {
  server.registerTool(
    'update-device',
    {
      title: 'Update Device',
      description: 'Update device properties such as name or boot options.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to update.'),
        name: z.string().optional().describe('New name for the device.'),
        bootOptions: z.record(z.unknown()).optional().describe('Boot options object (e.g. { wifiMac, ssid0, modelId }).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, name, bootOptions }: { instanceId: string; name?: string; bootOptions?: Record<string, unknown> }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const patchInstanceOptions: PatchInstanceOptions = {};
        if (name !== undefined) patchInstanceOptions.name = name;
        if (bootOptions !== undefined) {
          patchInstanceOptions.bootOptions = bootOptions as unknown as InstanceBootOptions;
        }
        const instance = await client.v3.instances.patch({ instanceId, patchInstanceOptions });
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
