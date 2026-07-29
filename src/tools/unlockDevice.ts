import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerUnlockDeviceTool(server: McpServer) {
  server.registerTool(
    'unlock-device',
    {
      title: 'Unlock Device',
      description: `Unlock a device.

      # Agent Notes
      - iOS only in practice. On Android this returns an "unimplemented type/operation"
        error. That is the expected response for the platform, not a failure of your
        workflow: do not retry it, and do not abort a MATRIX assessment because of it.
      - Requires the in-guest agent. A device reporting "on" is not necessarily ready;
        see 'get-app-install-status'.
      `,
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
        await client.agent.system.unlock({ instanceId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
