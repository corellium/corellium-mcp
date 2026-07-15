import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { capText, type ToolResult, toolError } from '../utils/toolResult';

export function registerGetFileTool(server: McpServer) {
  server.registerTool(
    'get-file',
    {
      title: 'Get File',
      description: 'Read a file from the device filesystem.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        devicePath: z.string().describe('Path to the file on the device (e.g. /etc/hosts).'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, devicePath }: { instanceId: string; devicePath: string }, extra): Promise<ToolResult> => {
      try {
        const client = getClientFromExtra(extra);
        const blob = await client.agent.files.get({ instanceId, filePath: devicePath });
        return { content: [{ type: 'text', text: capText(await blob.text()) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
