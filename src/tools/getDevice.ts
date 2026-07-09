import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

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
        const instance = await client.v3.instances.get({ instanceId });
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
