import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerGetConsoleLogTool(server: McpServer) {
  server.registerTool(
    'get-console-log',
    {
      title: 'Get Console Log',
      description: 'Returns the serial console log output from the device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const log = await client.v3.instances.getConsoleLog({ instanceId });
        return toolSuccess(log);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
