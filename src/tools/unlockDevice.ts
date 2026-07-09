import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { z } from 'zod';

export function registerUnlockDeviceTool(server: McpServer) {
  server.registerTool(
    'unlock-device',
    {
      title: 'Unlock Device',
      description: 'Unlock a device',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to unlock. Must be a valid instance ID.'),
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
        await client.v3.agent.system.unlock({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
