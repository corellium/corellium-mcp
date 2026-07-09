import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDisableCoreTraceTool(server: McpServer) {
  server.registerTool(
    'disable-coretrace',
    {
      title: 'Disable CoreTrace',
      description: 'Disables CoreTrace (syscall/strace) on the device.',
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
        await client.v3.coreTrace.stop({ instanceId });
        return toolSuccess({ success: true, instanceId });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
