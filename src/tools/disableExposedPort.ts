import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDisableExposedPortTool(server: McpServer) {
  server.registerTool(
    'disable-exposed-port',
    {
      title: 'Disable Exposed Port',
      description: 'Disable exposed port forwarding on the device instance.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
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
        await client.v3.instances.disableExposePort({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
