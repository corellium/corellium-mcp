import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerRunAppTool(server: McpServer) {
  server.registerTool(
    'run-app',
    {
      title: 'Run App',
      description: 'Launch an app on a device by its bundle ID.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to run the app on.'),
        bundleId: z.string().describe('The bundle ID of the app to run (e.g. com.example.app).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ instanceId, bundleId }: { instanceId: string; bundleId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.agent.apps.run({ instanceId, bundleId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
