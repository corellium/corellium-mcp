import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDeleteDeviceTool(server: McpServer) {
  server.registerTool(
    'delete-device',
    {
      title: 'Delete Device',
      description: 'Delete a device',
      inputSchema: {
        instanceId: z.string(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.instances.delete({ instanceId });
        return toolSuccess({ success: true, instanceId });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
