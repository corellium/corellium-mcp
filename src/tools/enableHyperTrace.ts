import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerEnableHyperTraceTool(server: McpServer) {
  server.registerTool(
    'enable-hypertrace',
    {
      title: 'Enable HyperTrace',
      description: 'Enables HyperTrace (kernel-level btrace) on the device.',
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
        await client.hyperTrace.start({ instanceId, enableBtraceBody: {} });
        return toolSuccess({ success: true, instanceId });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
