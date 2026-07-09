import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerGetPeripheralsTool(server: McpServer) {
  server.registerTool(
    'get-peripherals',
    {
      title: 'Get Peripherals',
      description: 'Gets the peripheral configuration for a device.',
      inputSchema: {
        instanceId: z.string(),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const result = await client.v3.instances.getPeripherals({ instanceId });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
