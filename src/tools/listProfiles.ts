import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerListProfilesTool(server: McpServer) {
  server.registerTool(
    'list-profiles',
    {
      title: 'List Profiles',
      description: 'Lists installed MDM/configuration profiles on an iOS device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the iOS device.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const profiles = await client.agent.profiles.list({ instanceId });
        return toolSuccess(profiles);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
