import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerGetDeviceTool(server: McpServer) {
  server.registerTool(
    'get-device',
    {
      title: 'Get Device',
      description: 'Get detailed information about a device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to retrieve.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const instance = await client.instances.get({ instanceId });
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
