import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';

export function registerDeleteDeviceTool(server: McpServer) {
  server.registerTool(
    'delete-device',
    {
      title: 'Delete Device',
      description: 'Delete a device',
      inputSchema: {
        instanceId: z.string(),
      },
    },
    async ({ instanceId }: { instanceId: string }) => {
      const d = await corellium.device(instanceId);
      await d.delete();
      return {
        content: [{ type: 'text', text: JSON.stringify(d) }],
      };
    }
  );
}
