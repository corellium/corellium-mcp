import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDeleteFileTool(server: McpServer) {
  server.registerTool(
    'delete-file',
    {
      title: 'Delete File',
      description: 'Delete a file from the device filesystem.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        devicePath: z.string().describe('Path to the file on the device to delete.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, devicePath }: { instanceId: string; devicePath: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.agent.files.delete({ instanceId, filePath: devicePath });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
