import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerWriteFileTool(server: McpServer) {
  server.registerTool(
    'write-file',
    {
      title: 'Write File',
      description: 'Write or overwrite a file on the device filesystem.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        devicePath: z.string().describe('Path on the device to write to (e.g. /tmp/config.json).'),
        content: z.string().describe('Content to write to the file.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, devicePath, content }: { instanceId: string; devicePath: string; content: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.agent.files.upload({
          instanceId,
          filePath: devicePath,
          body: new Blob([content]),
        });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}
