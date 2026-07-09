import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerGetKernelPanicsTool(server: McpServer) {
  server.registerTool(
    'get-kernel-panics',
    {
      title: 'Get Kernel Panics',
      description: 'Returns kernel panic logs from the device.',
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
        const panics = await client.v3.instances.getPanics({ instanceId });
        return toolSuccess(panics);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
